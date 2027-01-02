/**
 * BDD Scenario: access follows the store throughout the lifetime of its wallets and products.
 * Given a personal account with RUB and no USD
 * When the customer connects USD and later removes it
 * Then the dollar balance starts at zero and the funded ruble balance stays intact.
 * Given two owners, a worker, a bank, and a store with a revenue wallet
 * When ownership changes while transfers are open, including a period without owners
 * Then only current owners may see or spend the same balance.
 * Both parties can identify the transfer accounts and see only their own movements.
 * Given a product with several SKUs in one store
 * When a seller tries to list it in a second store through either catalogue route
 * Then the product and every SKU stay in the original store under its current owners.
 * Given two shops with the same owner and separate orders
 * When the owner searches, pages and opens an order through the Subject SDK
 * Then each store exposes only its own orders while the owner link exists.
 */
import { randomUUID } from "node:crypto";
import { Provider as KvProvider } from "@sps/providers-kv";
import { signJwt } from "@sps/backend-utils";
import { RBAC_JWT_SECRET, KV_PROVIDER } from "@sps/shared-utils";
import { withConsistencyTransaction } from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import type {
  ICatalogContext,
  IAccountWallet,
  IWalletOverview,
  IWalletResults,
  IAccountQuote,
} from "@sps/rbac/models/subject/sdk/model";
import { api as rbacModuleSubjectApi } from "@sps/rbac/models/subject/sdk/server";
import { walletSessions } from "../../../test-utils/wallet-session";
import { workAccounts } from "../../../test-utils/work-accounts";

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
});

interface IReceipt {
  receiptId: string;
}
type Session = Awaited<
  ReturnType<Awaited<ReturnType<typeof walletSessions>>["session"]>
>;

it("connects currencies at zero, keeps funds when editing and disconnects only unused currencies", async () => {
  const { subject, session } = await walletSessions();
  const { billing } = subject.modules;
  const rollback = new Error("Discard wallet settings fixture");
  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      const actor = await session();
      const [rub, usd] = await Promise.all(
        ["rub", "usd"].map(async (slug) => {
          const [currency] = await billing.currency.find({
            params: {
              filters: { and: [{ column: "slug", method: "eq", value: slug }] },
            },
          });
          return currency.id;
        }),
      );
      const { id } = await actor.read<{ id: string }>(actor.wallets, "POST", {
        title: "Travel",
        currencyIds: [rub],
      });
      const path = actor.wallets + "/" + id;
      const read = () => actor.read<IAccountWallet>(path);
      await actor.read(path + "/title", "PATCH", { title: "Travel funds" });
      expect((await read()).title).toBe("Travel funds");
      const change = (currencyIds: string[]) =>
        actor.read(path + "/currency-policy", "PATCH", { currencyIds });
      expect(await read()).toMatchObject({
        currencyIds: [rub],
        balances: [{ currencyId: rub, available: "0" }],
      });
      await billing.walletsToCurrencies.applyDelta(id, rub, "12.34");
      await change([rub, usd]);
      await change([usd, rub]);
      const both = await read();
      expect(both.balances).toHaveLength(2);
      expect(both.balances).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ currencyId: rub, available: "12.34" }),
          expect.objectContaining({ currencyId: usd, available: "0" }),
        ]),
      );
      expect(
        (
          await actor.request(path + "/currency-policy", "PATCH", {
            currencyIds: [usd],
          })
        ).status,
      ).toBe(409);
      expect((await read()).balances).toHaveLength(2);
      await change([rub]);
      expect(await read()).toMatchObject({
        currencyIds: [rub],
        balances: [{ currencyId: rub, available: "12.34" }],
      });
      await change([rub, usd]);
      expect((await read()).balances).toHaveLength(2);
      expect(
        (
          await actor.request(path + "/currency-policy", "PATCH", {
            currencyIds: [],
          })
        ).status,
      ).toBe(400);
      throw rollback;
    }),
  ).rejects.toBe(rollback);
});

it("checks an address without revealing balances, then sends from the signed-in customer to their bank", async () => {
  const { subject, session, api } = await walletSessions();
  const { billing, ecommerce } = subject.modules;
  const rollback = new Error("Discard transfer fixture");
  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      const sender = await session(),
        other = await session(),
        owner = await session(null);
      const store = await ecommerce.store.create({
        data: { slug: randomUUID() },
      });
      await subject.module.subjectsToEcommerceModuleStores.create({
        data: {
          subjectId: owner.id,
          ecommerceModuleStoreId: store.id,
          variant: "owner",
        },
      });
      const { open, bank, usd, storeWallet } = await workAccounts(
        subject,
        store.id,
        owner.id,
      );
      const source = await open(sender.id);
      const [rub] = await billing.currency.find({
        params: {
          filters: { and: [{ column: "slug", method: "eq", value: "rub" }] },
        },
      });
      const customer = await open(other.id, rub.id);
      const treasury = await billing.wallet.createWithCurrencies([usd.id]);
      await ecommerce.storesToBillingModuleWallets.assign({
        storeId: bank.id,
        walletId: treasury.id,
        currencyId: usd.id,
        role: "bank-settlement",
      });
      const product = await ecommerce.product.create({
        data: { slug: randomUUID(), kind: "service", type: "one_off" },
      });
      const offer = await ecommerce.storesToProducts.create({
        data: {
          storeId: bank.id,
          productId: product.id,
          sku: randomUUID(),
          settings: { standalone: true },
        },
      });
      await ecommerce.storesToProducts.bank.publish({
        storeId: bank.id,
        offerId: offer.id,
        currencyId: usd.id,
        fees: [],
        quoteSeconds: 180,
      });
      await billing.walletsToCurrencies.applyDelta(source, usd.id, "80");
      const path = sender.wallets + "/" + source;
      const recipient = (from: string, to = treasury.id) =>
        from + "/transfer-recipients/" + to + "?currencyId=" + usd.id;
      const company = (actor: Session) =>
        actor.store(store.id) + "/wallets/" + storeWallet;
      expect((await api.request(recipient(path))).status).toBe(403);
      expect(
        (await other.request(recipient(other.wallets + "/" + source))).status,
      ).toBe(403);
      expect((await other.request(recipient(company(other)))).status).toBe(403);
      expect(await owner.read(recipient(company(owner)))).toEqual({
        bankId: bank.id,
      });
      expect(await sender.read(recipient(path))).toEqual({ bankId: bank.id });
      expect(await sender.read(recipient(path, customer))).toEqual({
        bankId: bank.id,
      });
      expect(await sender.read(recipient(path, source))).toEqual({
        bankId: null,
      });
      expect(await sender.read(recipient(path, randomUUID()))).toEqual({
        bankId: null,
      });
      expect(
        (await sender.request(sender.wallets + "/" + treasury.id)).status,
      ).toBe(403);
      const unassigned = await billing.wallet.createWithCurrencies([usd.id]);
      await ecommerce.storesToBillingModuleWallets.assign({
        storeId: bank.id,
        walletId: unassigned.id,
        role: "servicing",
      });
      expect(await sender.read(recipient(path, unassigned.id))).toEqual({
        bankId: null,
      });
      const anotherBank = await ecommerce.store.create({
        data: { slug: randomUUID() },
      });
      await ecommerce.storesToBillingModuleWallets.assign({
        storeId: anotherBank.id,
        walletId: customer,
        role: "servicing",
      });
      expect(await sender.read(recipient(path, customer))).toEqual({
        bankId: null,
      });
      const terms = {
        recipientWalletId: treasury.id,
        currencyId: usd.id,
        targetCurrencyId: usd.id,
        quantity: "15",
        mode: "credit",
        purpose: "Transfer",
      };
      expect(
        (
          await sender.request(path + "/transfers/quote", "POST", {
            ...terms,
            recipientWalletId: customer,
          })
        ).status,
      ).toBe(409);
      const quote = await sender.read<IAccountQuote>(
        path + "/transfers/quote",
        "POST",
        terms,
      );
      expect(quote).toMatchObject({
        storeId: bank.id,
        debit: { amount: "15" },
        credit: { amount: "15" },
        fees: [],
      });
      const confirm = { quoteId: quote.id, operationKey: randomUUID() };
      const balance = async (id: string) =>
        (await billing.transaction.availableBalance(id, usd.id)).available;
      expect(await balance(source)).toBe("80");
      const receipt = await sender.read<IReceipt>(
        path + "/transfers/confirm",
        "POST",
        confirm,
      );
      expect(
        await sender.read(path + "/transfers/confirm", "POST", confirm),
      ).toEqual(receipt);
      expect(await balance(source)).toBe("65");
      expect(await balance(treasury.id)).toBe("15");
      expect(await sender.read(path + "/history")).toMatchObject({
        items: [{ id: receipt.receiptId, initiatorId: sender.id }],
      });
      throw rollback;
    }),
  ).rejects.toBe(rollback);
}, 60000);

it("preserves one store balance, history and the confirming subject after both owners leave", async () => {
  const { subject, api, session } = await walletSessions();
  const { billing, ecommerce } = subject.modules;
  const assignments = ecommerce.storesToBillingModuleWallets;
  const members = subject.module.subjectsToEcommerceModuleStores;
  const ownership = subject.module.subjectsToBillingModuleWallets;
  const audit = subject.module.subjectsToBillingModuleTransactions;
  const rollback = new Error("Discard store fixture");
  let walletId: string, storeId: string, assignmentId: string;
  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      const a = await session(),
        b = await session(),
        successor = await session(),
        worker = await session(),
        admin = await session("admin");
      storeId = (await ecommerce.store.create({ data: { slug: randomUUID() } }))
        .id;
      const membership = (who: Session, store = storeId, variant = "owner") =>
        members.create({
          data: { subjectId: who.id, ecommerceModuleStoreId: store, variant },
        });
      const currentRoles = async (who: Session) =>
        (await subject.module.subjectsToRoles.assignmentsForAccess(who.id))
          .map((row) => row.roleId)
          .sort();
      const originalRoles = await Promise.all(
        [a, b, successor, worker].map(currentRoles),
      );
      const linkA = await membership(a),
        linkB = await membership(b);
      const employee = await membership(worker, storeId, "crm-worker");
      const {
        open,
        bank,
        usd,
        storeWallet: legacy,
      } = await workAccounts(subject, storeId, a.id);
      await membership(worker, bank.id);
      const recipientWalletId = await open(successor.id);
      const currencyId = usd.id;

      // The existing secondary link and bank servicing are both independent of ownership.
      const personal = (who: Session, id: string) => who.wallets + "/" + id;
      const source = (who: Session, id = walletId, store = storeId) =>
        who.store(store) + "/wallets/" + id;
      const denied = async (
        who: Session,
        url: string,
        method = "GET",
        body?: unknown,
      ) => {
        const response = await who.request(url, method, body);
        expect([response.status, url]).toEqual([403, url]);
        expect(await response.text()).not.toContain('"balances"');
      };
      await denied(a, personal(a, legacy));
      await denied(worker, source(worker, legacy, bank.id));
      await denied(worker, source(worker, legacy));
      await denied(admin, source(admin, legacy));
      await denied(b, source(b, recipientWalletId));
      await denied(b, personal(b, recipientWalletId));
      expect(
        await successor.read(personal(successor, recipientWalletId)),
      ).toMatchObject({ id: recipientWalletId });
      await members.update({ id: employee.id, data: { variant: "owner" } });
      expect(await worker.read(source(worker, legacy))).toMatchObject({
        id: legacy,
      });
      await members.update({
        id: employee.id,
        data: { variant: "crm-worker" },
      });
      await denied(worker, source(worker, legacy));
      for (const row of await assignments.current({
        walletId: legacy,
        storeId,
      }))
        await assignments.endAssignment({ id: row.id });
      await denied(a, personal(a, legacy));
      await denied(a, source(a, legacy));

      const create = (who: Session) =>
        who.read<{ id: string }>(
          who.store(storeId) + "/revenue-accounts",
          "POST",
          { currencyId },
        );
      assignmentId = (await create(a)).id;
      expect(await create(b)).toEqual({ id: assignmentId });
      const assignment = await assignments.findById({ id: assignmentId });
      walletId = assignment!.walletId;
      expect(await ownership.forWallet(walletId)).toBeUndefined();
      await assignments.assign({
        storeId: bank.id,
        walletId,
        role: "servicing",
      });
      await billing.walletsToCurrencies.applyDelta(walletId, currencyId, "100");
      const balance = async (id = walletId) =>
        (await billing.transaction.availableBalance(id, currencyId)).available;
      const list = (who: Session) =>
        who.read<IAccountWallet[]>(who.store(storeId) + "/wallets");
      const history = (who: Session, filters?: Record<string, string>) =>
        who.read<IWalletResults["history"]>(
          source(who) +
            "/history" +
            (filters ? "?" + new URLSearchParams(filters) : ""),
        );
      const overview = await a.read<IWalletOverview>(a.wallets);
      expect(overview.wallets.map((row) => row.id)).not.toContain(walletId);
      expect(overview.wallets.map((row) => row.id)).not.toContain(
        recipientWalletId,
      );
      expect(overview).not.toHaveProperty("receipts");
      const policy = { currencyIds: [currencyId] };
      await denied(worker, worker.store(storeId) + "/wallet-options");
      await denied(worker, source(worker) + "/transfer-offers");
      await denied(worker, source(worker) + "/title", "PATCH", {
        title: "Forbidden",
      });
      await b.read(source(b) + "/title", "PATCH", {
        title: "  Shared account  ",
      });
      expect((await a.read<IAccountWallet>(source(a))).title).toBe(
        "Shared account",
      );
      expect((await list(a)).find((row) => row.id === walletId)?.title).toBe(
        "Shared account",
      );
      await b.read(source(b) + "/currency-policy", "PATCH", policy);
      expect((await b.read<IAccountWallet>(source(b))).currencyIds).toEqual([
        currencyId,
      ]);
      expect(await list(a)).toEqual(await list(b));
      expect(await list(b)).toMatchObject([
        { id: walletId, balances: [{ available: "100" }] },
      ]);
      expect((await history(b)).items).toEqual([]);
      expect((await api.request(source(a))).status).toBe(401);
      expect((await b.request(source(a))).status).toBe(401);
      await denied(worker, source(worker) + "/history");
      await denied(a, personal(a, walletId));
      await denied(b, b.store(storeId) + "/wallet-assignments", "POST", {
        walletId: recipientWalletId,
        role: "revenue",
        currencyId,
      });
      expect(
        (
          await a.request(source(a) + "/currency-policy", "PATCH", {
            ...policy,
            operation: "confirm",
          })
        ).status,
      ).toBe(400);
      await denied(a, a.path + "/billing-module/accounts", "POST", {
        data: {
          operation: "policy",
          walletId,
          currencyIds: [currencyId],
        },
      });
      expect((await b.read<IAccountWallet>(source(b))).currencyIds).toEqual([
        currencyId,
      ]);
      expect(
        await assignments.current({ storeId, role: "revenue" }),
      ).toMatchObject([{ walletId, id: assignmentId }]);

      const product = await ecommerce.product.create({
        data: { kind: "service", type: "one_off", slug: randomUUID() },
      });
      const offer = await ecommerce.storesToProducts.create({
        data: {
          storeId: bank.id,
          productId: product.id,
          sku: randomUUID(),
          settings: { standalone: true },
        },
      });
      await ecommerce.storesToProducts.bank.publish({
        storeId: bank.id,
        offerId: offer.id,
        currencyId,
        fees: [],
        quoteSeconds: 180,
      });
      const quote = async (who: Session, quantity = "20") => {
        const { id } = await who.read<IAccountQuote>(
          source(who) + "/transfers/quote",
          "POST",
          {
            recipientWalletId,
            currencyId,
            targetCurrencyId: currencyId,
            offerId: offer.id,
            mode: "debit",
            quantity,
            purpose: "Pay for supplies",
          },
        );
        return { quoteId: id, operationKey: randomUUID() };
      };
      const confirm = (who: Session) => source(who) + "/transfers/confirm";
      const pending = await quote(a),
        approved = await quote(b);
      await denied(
        b,
        personal(b, walletId) + "/exchanges/confirm",
        "POST",
        approved,
      );
      for (const suffix of [
        "/exchanges/confirm",
        "/payouts/confirm",
        "/store-funding/" + storeId + "/confirm",
      ]) {
        expect([403, 404]).toContain(
          (await b.request(source(b) + suffix, "POST", approved)).status,
        );
      }
      await members.delete({ id: linkA.id });
      await denied(a, confirm(a), "POST", pending);
      await denied(a, source(a) + "/history");
      await denied(a, source(a) + "/currency-policy", "PATCH", policy);
      expect(await balance()).toBe("100");
      expect((await history(b)).items).toEqual([]);
      // A transfer and its attribution must commit together, even if the audit write fails.
      const unavailable = jest
        .spyOn(audit, "recordInitiator")
        .mockRejectedValueOnce(new Error("Audit unavailable"));
      try {
        expect((await b.request(confirm(b), "POST", approved)).status).toBe(
          500,
        );
        expect(await balance()).toBe("100");
        expect(await balance(recipientWalletId)).toBe("0");
        expect((await history(b)).items).toEqual([]);
      } finally {
        unavailable.mockRestore();
      }
      const receipt = await b.read<IReceipt>(confirm(b), "POST", approved);
      expect(await b.read(confirm(b), "POST", approved)).toEqual(receipt);
      expect(await balance()).toBe("80");
      expect(await balance(recipientWalletId)).toBe("20");
      const before = await history(b);
      const transfer = {
        id: receipt.receiptId,
        initiatorId: b.id,
        senderWalletId: walletId,
        recipientWalletId,
      };
      expect(before.items).toMatchObject([
        {
          ...transfer,
          walletIds: [walletId],
          movements: [{ walletId, amount: "-20" }],
        },
      ]);
      expect(before.items[0]).not.toHaveProperty("recipientStoreTitle");
      const received = await successor.read<IWalletResults["history"]>(
        personal(successor, recipientWalletId) +
          "/history?transactionId=" +
          receipt.receiptId,
      );
      expect(received.items).toMatchObject([
        {
          ...transfer,
          walletIds: [recipientWalletId],
          movements: [{ walletId: recipientWalletId, amount: "20" }],
        },
      ]);
      const removed = await members.delete({ id: linkB.id });
      for (const former of [a, b]) {
        await denied(former, source(former));
        await denied(former, confirm(former), "POST", approved);
      }
      await denied(successor, source(successor));
      await members.restore({
        id: linkB.id,
        deletedAt: removed.deletedAt!.toISOString(),
      });
      expect(await history(b)).toEqual(before);
      await members.delete({ id: linkB.id });
      await membership(successor);
      expect(await history(successor)).toEqual(before);
      expect(await list(successor)).toMatchObject([
        { id: walletId, balances: [{ available: "80" }] },
      ]);
      expect(await assignments.findById({ id: assignmentId })).toEqual(
        assignment,
      );
      expect(
        await audit.find({
          params: {
            filters: {
              and: [
                {
                  column: "transactionId",
                  method: "eq",
                  value: receipt.receiptId,
                },
              ],
            },
          },
        }),
      ).toMatchObject([{ variant: "initiator", subjectId: b.id }]);
      expect(await balance()).toBe("80");

      // Both owners prepare a debit against the same available funds.
      await membership(b);
      await billing.walletsToCurrencies.applyDelta(walletId, currencyId, "20");
      const hold = await billing.transaction.createFinancialRecord({
        data: {
          currencyId,
          kind: "reserve",
          state: "held",
          purpose: "work",
          amount: "40",
        },
        precision: usd.minorUnitDigits!,
      });
      await billing.transactionsToWallets.attachParticipants(hold.id, {
        senderWalletId: walletId,
        recipientWalletId,
      });
      expect(await balance()).toBe("60");
      const first = await quote(successor, "50"),
        second = await quote(b, "50");
      const posted = await successor.read<IReceipt>(
        confirm(successor),
        "POST",
        first,
      );
      expect((await b.request(confirm(b), "POST", second)).status).toBe(402);
      expect(await successor.read(confirm(successor), "POST", first)).toEqual(
        posted,
      );
      expect(
        await billing.transaction.availableBalance(walletId, currencyId),
      ).toEqual({ total: "50", held: "40", available: "10" });
      expect(await balance(recipientWalletId)).toBe("70");
      const items = (await history(b)).items;
      const firstPage = await history(b, { limit: "1" });
      expect(firstPage.items).toEqual(items.slice(0, 1));
      expect(firstPage.nextCursor).toBeTruthy();
      const earlier = await history(b, {
        limit: "1",
        before: firstPage.nextCursor!,
      });
      expect(earlier.items).toHaveLength(1);
      expect(earlier.items).toEqual(items.slice(1, 2));
      expect(
        (await history(b, { transactionId: earlier.items[0].id, limit: "1" }))
          .items,
      ).toEqual(earlier.items);
      expect(
        (await history(b, { limit: "1", transactionId: receipt.receiptId }))
          .items,
      ).toEqual(before.items);
      expect((await history(b, { kind: "exchange" })).items).toEqual([]);
      const unrelated = await billing.transaction.createFinancialRecord({
        data: {
          currencyId,
          kind: "reserve",
          state: "held",
          purpose: "work",
          amount: "1",
        },
        precision: usd.minorUnitDigits!,
      });
      await billing.transactionsToWallets.attachParticipants(unrelated.id, {
        senderWalletId: recipientWalletId,
        recipientWalletId: legacy,
      });
      expect((await history(b, { transactionId: unrelated.id })).items).toEqual(
        [],
      );
      await denied(
        worker,
        source(worker) + "/history?transactionId=" + receipt.receiptId,
      );
      expect(items.filter((row) => row.id === posted.receiptId)).toMatchObject([
        { initiatorId: successor.id },
      ]);
      expect(items.find((row) => row.id === receipt.receiptId)).toEqual(
        before.items[0],
      );
      // Enabling a second currency does not assign that currency to this company.
      const [rub] = await billing.currency.find({
        params: {
          filters: { and: [{ column: "slug", method: "eq", value: "rub" }] },
        },
      });
      const currencyIds = [currencyId, rub.id];
      await b.read(source(b) + "/currency-policy", "PATCH", {
        currencyIds,
      });
      const account = await successor.read<IAccountWallet>(source(successor));
      expect(account.currencyIds.slice().sort()).toEqual(
        currencyIds.slice().sort(),
      );
      expect(account.balances).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            currencyId: rub.id,
            roles: [],
            available: "0",
          }),
          expect.objectContaining({ currencyId }),
        ]),
      );
      await b.read(b.store(storeId) + "/wallet-assignments", "POST", {
        walletId,
        sourceStoreId: storeId,
        currencyId,
        role: "work-funding",
      });
      expect(await successor.read(source(successor))).toMatchObject({
        balances: expect.arrayContaining([
          expect.objectContaining({
            currencyId,
            roles: expect.arrayContaining(["revenue", "work-funding"]),
          }),
          expect.objectContaining({ currencyId: rub.id, roles: [] }),
        ]),
      });
      expect(
        await Promise.all([a, b, successor, worker].map(currentRoles)),
      ).toEqual(originalRoles);
      throw rollback;
    }),
  ).rejects.toBe(rollback);
  for (const params of [undefined, { deleted: "only" as const }]) {
    expect(
      await billing.wallet.findById({ id: walletId!, params }),
    ).toBeUndefined();
    expect(
      await assignments.findById({ id: assignmentId!, params }),
    ).toBeUndefined();
    expect(
      await ecommerce.store.findById({ id: storeId!, params }),
    ).toBeUndefined();
  }
}, 120000);

it("lets either signed-in owner manage a store account without assigning a role", async () => {
  const { subject, session } = await walletSessions();
  const rollback = new Error("Discard account permissions fixture");
  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      const owner = await session(null),
        other = await session(null);
      const { subjectsToEcommerceModuleStores: members, subjectsToRoles } =
        subject.module;
      const store = await subject.modules.ecommerce.store.create({
        data: { slug: randomUUID() },
      });
      const join = (who: Session) =>
        members.create({
          data: {
            subjectId: who.id,
            ecommerceModuleStoreId: store.id,
            variant: "owner",
          },
        });
      const first = await join(owner);
      const { storeWallet, usd } = await workAccounts(
        subject,
        store.id,
        owner.id,
      );
      const path = (who: Session) =>
        who.store(store.id) + "/wallets/" + storeWallet;
      expect((await other.request(path(other))).status).toBe(403);
      await join(other);
      for (const who of [owner, other]) {
        const options = await who.read(who.store(store.id) + "/wallet-options");
        expect(options).toEqual({
          currencies: expect.arrayContaining([
            expect.objectContaining({ id: usd.id }),
          ]),
          servicingBanks: expect.any(Array),
        });
        expect(await who.read(path(who) + "/transfer-offers")).toEqual(
          expect.any(Array),
        );
        const card = await who.read<IAccountWallet>(path(who));
        expect(card.id).toBe(storeWallet);
        expect(card).not.toHaveProperty("actions");
        expect(card).not.toHaveProperty("receipts");
        expect(await who.read(path(who) + "/history")).toMatchObject({
          items: [],
        });
        await who.read(path(who) + "/currency-policy", "PATCH", {
          currencyIds: [usd.id],
        });
        expect(await subjectsToRoles.assignmentsForAccess(who.id)).toEqual([]);
      }
      await members.delete({ id: first.id });
      expect((await owner.request(path(owner) + "/history")).status).toBe(403);
      expect(
        (
          await owner.request(path(owner) + "/currency-policy", "PATCH", {
            currencyIds: [usd.id],
          })
        ).status,
      ).toBe(403);
      expect(await other.read(path(other))).toMatchObject({ id: storeWallet });
      expect(
        (await other.read<IAccountWallet>(path(other))).currencyIds,
      ).toEqual([usd.id]);

      // A project may restrict a single HTTP operation independently of store membership.
      const { role } = subject.module;
      const { permission, rolesToPermissions } = role.module;
      const [admin] = await role.find({
        params: {
          filters: { and: [{ column: "slug", method: "eq", value: "admin" }] },
        },
      });
      const confirm = path(other) + "/transfers/confirm";
      const route = await permission.resolveByRoute({
        permission: { type: "HTTP", route: confirm, method: "POST" },
      });
      await rolesToPermissions.create({
        data: { roleId: admin.id, permissionId: route.permission!.id },
      });
      expect((await other.request(confirm, "POST", {})).status).toBe(403);
      expect(await other.read(path(other) + "/history")).toMatchObject({
        items: [],
      });
      throw rollback;
    }),
  ).rejects.toBe(rollback);
}, 120000);

it("keeps all SKUs in one store and lets only current owners manage their product and attributes", async () => {
  const { subject, session } = await walletSessions();
  const rollback = new Error("Discard store catalogue");
  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      const a = await session(),
        b = await session(),
        seller = await session();
      const { ecommerce, billing } = subject.modules;
      const { subjectsToEcommerceModuleStores: members } = subject.module;
      const store = await ecommerce.store.create({
          data: { slug: randomUUID() },
        }),
        second = await ecommerce.store.create({ data: { slug: randomUUID() } });
      const join = (who: Session, storeId = store.id) =>
        members.create({
          data: {
            subjectId: who.id,
            ecommerceModuleStoreId: storeId,
            variant: "owner",
          },
        });
      const first = await join(a);
      await join(b);
      await join(seller, second.id);
      const money = await billing.currency.create({
        data: { slug: randomUUID(), title: "test", symbol: "X" },
      });
      const prices = [{ currencyId: money.id, amount: "12.50" }];
      const shop = (who: Session) => who.path + "/ecommerce-module";
      const products = (who: Session, storeId = store.id) =>
        shop(who) + "/stores/" + storeId + "/products";
      interface ICreation {
        product: { id: string };
        offer: { id: string };
      }
      const data = {
        product: {
          title: { en: "Test" },
          kind: "digital",
          formula: "unit_price * quantity",
        },
        prices,
      };
      expect(
        (await seller.request(products(seller), "POST", { data })).status,
      ).toBe(403);
      expect(
        (
          await a.request(shop(a) + "/offers", "POST", {
            data: { ...data, storeId: store.id },
          })
        ).status,
      ).toBe(403);
      expect(
        (
          await a.request(products(a), "POST", {
            data: { ...data, storeId: second.id },
          })
        ).status,
      ).toBe(422);
      const { product, offer } = await a.read<ICreation>(products(a), "POST", {
        data,
      });
      const extraOffer = (who: Session, storeId = store.id) =>
        products(who, storeId) + "/" + product.id + "/offers";
      const secondSku = await b.read<ICreation>(extraOffer(b), "POST", {
        data: { prices },
      });
      const response = await seller.request(
        extraOffer(seller, second.id),
        "POST",
        { data: { prices } },
      );
      expect(response.status).toBe(409);
      // The product still belongs to one store when the same person owns both.
      await join(b, second.id);
      const direct = await b.request(
        shop(b) + `/stores/${second.id}/offers`,
        "POST",
        { data: { productId: product.id, sku: randomUUID() } },
      );
      expect(direct.status).toBe(409);
      const savedOffers = await ecommerce.storesToProducts.find({
        params: {
          filters: {
            and: [{ column: "productId", method: "eq", value: product.id }],
          },
        },
      });
      expect(savedOffers.map((row) => row.id).sort()).toEqual(
        [offer.id, secondSku.offer.id].sort(),
      );
      expect(savedOffers.map((row) => row.storeId)).toEqual([
        store.id,
        store.id,
      ]);
      const update = async (who: Session, storeId: string, title: string) => {
        const saved = await ecommerce.product.findById({ id: product.id });
        return who.request(
          shop(who) + "/stores/" + storeId + "/products/" + product.id,
          "PATCH",
          {
            data: {
              product: {
                expectedUpdatedAt: saved!.updatedAt.toISOString(),
                language: "en",
                title,
                shortDescription: "",
                description: "",
              },
            },
          },
        );
      };
      const attribute = (who: Session, type: "product" | "offer", id: string) =>
        who.request(
          shop(who) +
            (type === "product"
              ? `/products/${id}/attributes`
              : `/stores/${store.id}/offers/${id}/attributes`),
          "POST",
          {
            data: {
              key: "test-" + randomUUID(),
              field: "string",
              string: "x",
            },
          },
        );
      expect((await update(b, store.id, "Revised")).status).toBe(200);
      expect((await attribute(b, "product", product.id)).status).toBe(200);
      expect((await attribute(b, "offer", offer.id)).status).toBe(200);
      expect(
        (await attribute(seller, "offer", secondSku.offer.id)).status,
      ).toBe(403);
      expect((await attribute(seller, "product", product.id)).status).toBe(403);
      expect((await update(b, second.id, "Wrong store")).status).toBe(404);
      await members.delete({ id: first.id });
      expect((await a.request(products(a), "POST", { data })).status).toBe(403);
      expect((await update(a, store.id, "Stale")).status).toBe(403);
      expect((await attribute(a, "product", product.id)).status).toBe(403);
      expect((await attribute(a, "offer", offer.id)).status).toBe(403);
      expect(
        await ecommerce.product.findById({ id: product.id }),
      ).toMatchObject({ title: { en: "Revised" } });
      expect((await update(b, store.id, "Still managed")).status).toBe(200);
      throw rollback;
    }),
  ).rejects.toBe(rollback);
}, 120000);

it("gives the store's successor access to a legacy product even when its creator has a personal link", async () => {
  const { subject, session } = await walletSessions();
  const rollback = new Error("Discard legacy catalogue");
  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      const owner = await session(),
        successor = await session();
      const { ecommerce } = subject.modules;
      const {
        subjectsToEcommerceModuleStores: members,
        subjectsToEcommerceModuleProducts: products,
      } = subject.module;
      const store = await ecommerce.store.create({
        data: { slug: randomUUID() },
      });
      const join = (who: Session, storeId: string) =>
        members.create({
          data: {
            subjectId: who.id,
            ecommerceModuleStoreId: storeId,
            variant: "owner",
          },
        });
      const original = await join(owner, store.id);
      await join(successor, store.id);
      const item = await ecommerce.product.create({
        data: { slug: randomUUID(), kind: "digital", type: "one_off" },
      });
      await products.create({
        data: {
          subjectId: owner.id,
          ecommerceModuleProductId: item.id,
          variant: "owner",
        },
      });
      const offers = ecommerce.storesToProducts;
      const source = await offers.create({
        data: {
          storeId: store.id,
          productId: item.id,
          sku: randomUUID(),
          settings: { standalone: true },
        },
      });
      const edit = (who: Session) =>
        who.request(
          who.path + `/ecommerce-module/products/${item.id}/attributes`,
          "POST",
          {
            data: {
              key: "test-" + randomUUID(),
              field: "string",
              string: "x",
            },
          },
        );
      expect((await edit(successor)).status).toBe(200);
      await offers.update({
        id: source.id,
        data: { settings: { standalone: true, closedForNewOrders: true } },
      });
      await members.delete({ id: original.id });
      expect((await edit(owner)).status).toBe(403);
      expect((await edit(successor)).status).toBe(200);
      await offers.delete({ id: source.id });
      const catalogue = (who: Session) =>
        who.read<ICatalogContext>(
          who.path + "/ecommerce-module/catalogue-context",
        );
      const current = await catalogue(successor);
      expect(current.storeIdByProductId[item.id]).toBe(store.id);
      expect(current.offers.map((row) => row.id)).not.toContain(source.id);
      const former = await catalogue(owner);
      expect(former.storeIdByProductId[item.id]).toBeUndefined();
      expect(former.ownedProductIds).not.toContain(item.id);
      expect((await edit(owner)).status).toBe(403);
      expect((await edit(successor)).status).toBe(200);
      throw rollback;
    }),
  ).rejects.toBe(rollback);
}, 120000);

it("opens a store by ID and keeps order search, pagination and details inside it", async () => {
  const { subject, session } = await walletSessions();
  const rollback = new Error("Discard store orders");
  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      const owner = await session(null);
      const other = await session(null);
      const { ecommerce } = subject.modules;
      const link = subject.module.subjectsToEcommerceModuleStores;
      async function shop() {
        const store = await ecommerce.store.create({
          data: { slug: randomUUID() },
        });
        const membership = await link.create({
          data: {
            subjectId: owner.id,
            ecommerceModuleStoreId: store.id,
            variant: "owner",
          },
        });
        return { store, membership };
      }
      const first = await shop();
      const second = await shop();
      const place = async (storeId: string) => {
        const order = await ecommerce.order.create({
          data: { status: "paid" },
        });
        await ecommerce.storesToOrders.create({
          data: { storeId, orderId: order.id },
        });
        return order.id;
      };
      const orders = [await place(first.store.id), await place(first.store.id)];
      const foreign = await place(second.store.id);
      const stores = owner.path + "/ecommerce-module/stores";
      const path = stores + "/" + first.store.id;
      const list = path + "/orders";
      const detail = list + "/" + orders[0];
      const host = "http://orders.test";
      const fetch = globalThis.fetch;
      const transport = jest
        .spyOn(globalThis, "fetch")
        .mockImplementation(async (input, init) => {
          const url = new URL(
            typeof input === "string"
              ? input
              : input instanceof URL
                ? input.href
                : input.url,
          );
          if (url.origin !== host) return fetch(input, init);
          return owner.request(url.pathname + url.search, init?.method);
        });
      try {
        const sessionProps = { id: owner.id, host };
        const matches = await rbacModuleSubjectApi.ecommerceModuleStoreFind({
          ...sessionProps,
          params: { storeSlug: first.store.slug },
        });
        expect(matches.map(({ id }) => id)).toEqual([first.store.id]);
        const scope = {
          ...sessionProps,
          ecommerceModuleStoreId: first.store.id,
        };
        const selected =
          await rbacModuleSubjectApi.ecommerceModuleStoreFindById(scope);
        expect(selected).toMatchObject({
          id: first.store.id,
          slug: first.store.slug,
          variants: ["owner"],
        });
        const page = (offset: number) =>
          rbacModuleSubjectApi.ecommerceModuleStoreFindByIdOrderFind({
            ...scope,
            params: { offset, limit: 1 },
          });
        const one = await page(0);
        expect(one).toMatchObject({ total: 2, nextOffset: 1 });
        const two = await page(one.nextOffset!);
        expect([...one.items, ...two.items].map(({ id }) => id).sort()).toEqual(
          [...orders].sort(),
        );
        const filtered =
          await rbacModuleSubjectApi.ecommerceModuleStoreFindByIdOrderFind({
            ...scope,
            params: { search: orders[0] },
          });
        expect(filtered.items.map(({ id }) => id)).toEqual([orders[0]]);
        const order =
          await rbacModuleSubjectApi.ecommerceModuleStoreFindByIdOrderFindById({
            ...scope,
            ecommerceModuleOrderId: orders[0],
          });
        expect(order).toMatchObject({ id: orders[0], status: "paid" });
      } finally {
        transport.mockRestore();
      }
      expect((await owner.request(list + "/" + foreign)).status).toBe(404);
      expect(
        (await owner.request(list + "?storeId=" + second.store.id)).status,
      ).toBe(422);
      expect((await owner.request(detail + "?orderId=" + foreign)).status).toBe(
        422,
      );
      expect((await other.request(detail)).status).toBe(401);
      expect(
        (await other.request(detail.replace(owner.path, other.path))).status,
      ).toBe(403);
      await link.delete({ id: first.membership.id });
      for (const resource of [path, list, detail])
        expect((await owner.request(resource)).status).toBe(403);
      const secondOrders = stores + "/" + second.store.id + "/orders";
      const secondDetail = secondOrders + "/" + foreign;
      expect(await owner.read(secondDetail)).toMatchObject({ id: foreign });

      const { role } = subject.module;
      const { permission, rolesToPermissions } = role.module;
      const [admin] = await role.find({
        params: {
          filters: { and: [{ column: "slug", method: "eq", value: "admin" }] },
        },
      });
      const readOrder = await permission.resolveByRoute({
        permission: { type: "HTTP", route: secondDetail, method: "GET" },
      });
      await rolesToPermissions.create({
        data: { roleId: admin.id, permissionId: readOrder.permission!.id },
      });
      expect((await owner.request(secondDetail)).status).toBe(403);
      expect(await owner.read(secondOrders)).toMatchObject({
        total: 1,
        items: [{ id: foreign }],
      });
      throw rollback;
    }),
  ).rejects.toBe(rollback);
}, 120000);

it("lets either linked owner maintain the same funnel and enforces a separate permission for each stage action", async () => {
  const { subject, session } = await walletSessions();
  const rollback = new Error("Discard store workflow");
  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      const owner = await session(null),
        other = await session(null),
        unrelated = await session("admin");
      const store = await subject.modules.ecommerce.store.create({
        data: { slug: randomUUID() },
      });
      const foreign = await subject.modules.ecommerce.store.create({
        data: { slug: randomUUID() },
      });
      const memberships = subject.module.subjectsToEcommerceModuleStores;
      const grant = (actor: Session, storeId = store.id) =>
        memberships.create({
          data: {
            subjectId: actor.id,
            ecommerceModuleStoreId: storeId,
            variant: "owner",
          },
        });
      const first = await grant(owner);
      const second = await grant(other);
      await grant(other, foreign.id);
      const workflows = (actor: Session, storeId = store.id) =>
        actor.path +
        "/ecommerce-module/stores/" +
        storeId +
        "/crm-module/funnels";
      const assignee = await session(null);
      await memberships.create({
        data: {
          subjectId: assignee.id,
          ecommerceModuleStoreId: store.id,
          variant: "crm-worker",
        },
      });
      const initial = {
        id: "brief",
        name: "Brief",
        actions: [],
        defaultAssigneeSubjectId: assignee.id,
      };
      const draft = {
        name: "Consulting",
        kind: "consultation",
        operationKey: randomUUID(),
        definition: { initialStageId: "brief", stages: [initial] },
      };
      expect(
        (await unrelated.request(workflows(unrelated), "POST", { data: draft }))
          .status,
      ).toBe(403);
      interface IResult {
        data: {
          id: string;
          revision: number;
          name: string;
          definition: { stages: { id: string; name: string }[] };
          bindings: { formIds: string[] };
        };
      }
      const { data: created } = await owner.read<IResult>(
        workflows(owner),
        "POST",
        { data: draft },
      );
      const funnel = (actor: Session, storeId = store.id) =>
        workflows(actor, storeId) + "/" + created.id;
      const stages = (actor: Session) => funnel(actor) + "/stages";
      const stage = { ...initial, id: "review", name: "Review" };
      const add = { expectedRevision: created.revision, stage };
      const count = (who: Session, path: string) =>
        workflows(who).replace("/crm-module/funnels", "/" + path);
      for (const path of [
        "product-count",
        "order-count",
        "crm-module/task-count",
      ]) {
        expect(await owner.read(count(owner, path))).toEqual({ count: 0 });
        expect((await unrelated.request(count(unrelated, path))).status).toBe(
          403,
        );
      }
      expect((await owner.request(count(owner, "overview"))).status).toBe(403);
      const manager = await session(null);
      const finance = await session(null);
      for (const [actor, variant] of [
        [manager, "crm-manager"],
        [finance, "crm-manager-finance"],
      ] as const) {
        await memberships.create({
          data: {
            subjectId: actor.id,
            ecommerceModuleStoreId: store.id,
            variant,
          },
        });
        expect((await actor.request(workflows(actor))).status).toBe(200);
        expect(
          (await actor.request(stages(actor), "POST", { data: add })).status,
        ).toBe(403);
      }
      const readBack = () =>
        subject.modules.ecommerce.storesToCrmModuleFunnels.get(
          store.id,
          created.id,
        );
      expect((await readBack()).revision).toBe(created.revision);
      expect(
        (await owner.request(stages(other), "POST", { data: add })).status,
      ).toBe(401);
      expect(
        (
          await other.request(funnel(other, foreign.id) + "/stages", "POST", {
            data: add,
          })
        ).status,
      ).toBe(404);
      expect(
        (
          await other.request(stages(other), "POST", {
            data: { ...add, storeId: foreign.id },
          })
        ).status,
      ).toBe(422);
      const { data: added } = await other.read<IResult>(stages(other), "POST", {
        data: add,
      });
      expect(added.definition.stages.map((s) => s.id)).toEqual([
        "brief",
        "review",
      ]);
      const change = {
        expectedRevision: added.revision,
        stage: { ...stage, name: "Approval" },
      };
      expect(
        (
          await other.request(stages(other) + "/brief", "PATCH", {
            data: change,
          })
        ).status,
      ).toBe(400);
      expect(
        (await other.request(stages(other), "POST", { data: change })).status,
      ).toBe(409);
      await memberships.delete({ id: first.id });
      expect(
        (
          await owner.request(stages(owner) + "/review", "PATCH", {
            data: change,
          })
        ).status,
      ).toBe(403);
      const { data: edited } = await other.read<IResult>(
        stages(other) + "/review",
        "PATCH",
        { data: change },
      );
      expect(
        edited.definition.stages.find((s) => s.id === "review")?.name,
      ).toBe("Approval");
      const del = stages(other) + "/review";
      const { role } = subject.module;
      const { permission, rolesToPermissions } = role.module;
      const [admin] = await role.find({
        params: {
          filters: { and: [{ column: "slug", method: "eq", value: "admin" }] },
        },
      });
      const removal = await permission.resolveByRoute({
        permission: { type: "HTTP", route: del, method: "DELETE" },
      });
      await rolesToPermissions.create({
        data: { roleId: admin.id, permissionId: removal.permission!.id },
      });
      expect(
        (
          await other.request(
            del +
              "?expectedRevision=" +
              edited.revision +
              "&targetStageId=brief",
            "DELETE",
          )
        ).status,
      ).toBe(403);
      const { data: renamed } = await other.read<IResult>(
        funnel(other) + "/settings",
        "PATCH",
        {
          data: {
            expectedRevision: edited.revision,
            name: "Updated consulting",
          },
        },
      );
      expect(renamed.name).toBe("Updated consulting");
      expect(renamed.bindings).toEqual(created.bindings);
      expect(renamed.definition.stages.map((s) => s.id)).toEqual([
        "brief",
        "review",
      ]);
      expect((await other.request(del, "PATCH", { data: change })).status).toBe(
        409,
      );
      await memberships.delete({ id: second.id });
      for (const actor of [other, manager, finance]) {
        expect(
          (await actor.request(workflows(actor), "POST", { data: draft }))
            .status,
        ).toBe(403);
        expect(
          (
            await actor.request(stages(actor), "POST", {
              data: {
                expectedRevision: renamed.revision,
                stage: { ...stage, id: "orphan" },
              },
            })
          ).status,
        ).toBe(403);
      }
      expect((await readBack()).revision).toBe(renamed.revision);
      const successor = await session(null);
      await grant(successor);
      const { data: resumed } = await successor.read<IResult>(
        funnel(successor) + "/settings",
        "PATCH",
        {
          data: {
            expectedRevision: renamed.revision,
            name: "Resumed consulting",
          },
        },
      );
      expect(resumed.name).toBe("Resumed consulting");
      expect((await readBack()).id).toBe(created.id);
      throw rollback;
    }),
  ).rejects.toBe(rollback);
}, 120000);

it("requires an operator for direct order links, URL imports and bulk notification delivery", async () => {
  const { subject, session } = await walletSessions();
  const rollback = new Error("Discard permission checks");
  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      const buyer = await session(),
        operator = await session("admin");
      for (const [method, route] of [
        [
          "GET",
          "/api/ecommerce/orders/" + randomUUID() + "/checkout-attributes",
        ],
        [
          "HEAD",
          "/api/ecommerce/orders/" + randomUUID() + "/checkout-attributes",
        ],
        ["POST", "/api/rbac/subjects-to-ecommerce-module-orders"],
        [
          "DELETE",
          "/api/rbac/subjects-to-ecommerce-module-orders/" + randomUUID(),
        ],
        ["POST", "/api/file-storage/files/create-from-url"],
        ["POST", "/api/notification/topics/send-all"],
      ]) {
        const check = async (actor?: Session) =>
          subject.isAuthorizedService.execute({
            authorization: {
              value: actor
                ? await signJwt(
                    {
                      subjectId: actor.id,
                      type: "access",
                      lifetimeInSeconds: 120,
                    },
                    RBAC_JWT_SECRET!,
                  )
                : undefined,
            },
            permission: { type: "HTTP", method, route },
          });
        await expect(check()).rejects.toThrow("Permission error");
        await expect(check(buyer)).rejects.toThrow("Permission error");
        await expect(check(operator)).resolves.toMatchObject({
          ok: true,
          public: false,
        });
      }
      throw rollback;
    }),
  ).rejects.toBe(rollback);
}, 120000);

/**
 * BDD Scenario
 * Given a training profile with one private instruction and a shared one
 * When a job selects instructions and the owner then unlinks the private one
 * Then only the assigned profile receives it, and only while the link exists.
 */
it("limits private execution instructions to the linked employee even for explicit selections", async () => {
  const { subject } = await walletSessions();
  const { profile, skill, profilesToSkills } = subject.modules.social;
  const rollback = new Error("Discard instruction fixture");
  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      const first = await profile.create({ data: { slug: randomUUID() } });
      const second = await profile.create({ data: { slug: randomUUID() } });
      const personal = await skill.create({
        data: {
          variant: "private",
          slug: "store-employee-" + first.id + "-offer",
          title: "Offer",
          description: "Use store terms",
        },
      });
      const shared = await skill.create({
        data: { variant: "default", slug: randomUUID(), title: "Welcome" },
      });
      const owned = await profilesToSkills.create({
        data: { profileId: first.id, skillId: personal.id, variant: "owner" },
      });
      for (const { id } of [first, second]) {
        await profilesToSkills.create({
          data: { profileId: id, skillId: shared.id, variant: "default" },
        });
      }
      await profilesToSkills.create({
        data: {
          profileId: second.id,
          skillId: personal.id,
          variant: "default",
        },
      });
      const selection = [personal.id, shared.id];
      const instructions = async (profileId: string, ids?: string[]) =>
        (await profilesToSkills.linkedSkills(profileId, ids)).map(
          ({ id }) => id,
        );
      expect(await instructions(first.id, selection)).toEqual(selection);
      expect(await instructions(first.id)).toContain(personal.id);
      expect(await instructions(second.id, selection)).toEqual([shared.id]);
      await profilesToSkills.delete({ id: owned.id });
      expect(await instructions(first.id, selection)).toEqual([shared.id]);
      throw rollback;
    }),
  ).rejects.toBe(rollback);
}, 120000);
