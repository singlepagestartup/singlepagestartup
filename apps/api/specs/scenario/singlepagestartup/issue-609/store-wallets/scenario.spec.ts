/**
 * BDD Scenario: access follows the store throughout a wallet's lifetime.
 * Given two owners, a worker, a bank, and a store with a revenue wallet
 * When ownership changes while transfers are open, including a period without owners
 * Then only current owners with the corresponding HTTP grants may see or spend the same balance.
 */
import { randomUUID } from "node:crypto";
import { Provider as KvProvider } from "@sps/providers-kv";
import { KV_PROVIDER } from "@sps/shared-utils";
import { withConsistencyTransaction } from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import type {
  IAccountWallet,
  IWalletOverview,
  IWalletResults,
  IAccountQuote,
} from "@sps/rbac/models/subject/sdk/model";
import { Service as WalletPermissionsMigration } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/startup/billing/wallet-permissions-migration";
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
      const linkA = await membership(a),
        linkB = await membership(b);
      const admins = async (who: Session) => {
        const links = await subject.module.subjectsToRoles.assignmentsForAccess(
          who.id,
        );
        const roles = await subject.module.role.find({
          params: {
            filters: {
              and: [
                {
                  column: "id",
                  method: "inArray",
                  value: links.map((link) => link.roleId),
                },
                { column: "variant", method: "eq", value: "store-admin" },
              ],
            },
          },
        });
        return roles.map(({ id }) => id);
      };
      const shared = await admins(a);
      expect(shared).toHaveLength(1);
      expect(await admins(b)).toEqual(shared);
      await subject.module.role.update({
        id: shared[0],
        data: { slug: randomUUID(), title: "Local shop administrators" },
      });
      const employee = await membership(worker, storeId, "crm-worker");
      expect(await admins(worker)).toEqual([]);
      await members.update({ id: employee.id, data: { variant: "owner" } });
      expect(await admins(worker)).toEqual(shared);
      await members.update({
        id: employee.id,
        data: { variant: "crm-worker" },
      });
      expect(await admins(worker)).toEqual([]);
      const {
        open,
        bank,
        usd,
        storeWallet: legacy,
      } = await workAccounts(subject, storeId, a.id);
      await membership(worker, bank.id);
      const bankAdmins = await admins(worker);
      expect(bankAdmins).toHaveLength(1);
      expect(bankAdmins).not.toEqual(shared);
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
      const legacyPermission = () =>
        subject.module.role.module.permission.resolveByRoute({
          permission: { type: "HTTP", route: source(a, legacy), method: "GET" },
        });
      expect((await legacyPermission()).permission?.path).toContain(
        "/stores/" + storeId + "/billing-module/wallets/" + legacy,
      );
      for (const row of await assignments.current({
        walletId: legacy,
        storeId,
      }))
        await assignments.endAssignment({ id: row.id });
      await denied(a, personal(a, legacy));
      await denied(a, source(a, legacy));
      expect((await legacyPermission()).permission).toBeFalsy();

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
      const history = (who: Session) =>
        who.read<IWalletResults["history"]>(source(who) + "/history");
      const overview = await a.read<IWalletOverview>(a.wallets);
      expect(overview.wallets.map((row) => row.id)).not.toContain(walletId);
      expect(overview.wallets.map((row) => row.id)).not.toContain(
        recipientWalletId,
      );
      expect(overview).not.toHaveProperty("receipts");
      const policy = { mode: "multi", currencyIds: [currencyId] };
      await b.read(source(b) + "/currency-policy", "PATCH", policy);
      expect(await billing.wallet.findById({ id: walletId })).toMatchObject({
        currencyMode: "multi",
      });
      expect(await list(a)).toEqual(await list(b));
      expect(await list(b)).toMatchObject([
        { id: walletId, balances: [{ available: "100" }] },
      ]);
      expect((await history(b)).items).toEqual([]);
      expect((await api.request(source(a))).status).toBe(403);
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
          mode: "single",
          currencyIds: [currencyId],
        },
      });
      expect(
        (await billing.wallet.findById({ id: walletId }))?.currencyMode,
      ).toBe("multi");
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
      await denied(b, source(b) + "/exchanges/confirm", "POST", approved);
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
      expect(before.items).toMatchObject([
        { id: receipt.receiptId, initiatorId: b.id },
      ]);
      const removed = await members.delete({ id: linkB.id });
      for (const former of [a, b]) {
        await denied(former, source(former));
        await denied(former, confirm(former), "POST", approved);
      }
      await denied(successor, source(successor));
      expect(await admins(a)).toEqual([]);
      expect(await admins(b)).toEqual([]);
      await members.restore({
        id: linkB.id,
        deletedAt: removed.deletedAt!.toISOString(),
      });
      expect(await admins(b)).toEqual(shared);
      expect(await history(b)).toEqual(before);
      await members.delete({ id: linkB.id });
      expect(await admins(b)).toEqual([]);
      await membership(successor);
      expect(await admins(successor)).toEqual(shared);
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
      expect(items.filter((row) => row.id === posted.receiptId)).toMatchObject([
        { initiatorId: successor.id },
      ]);
      expect(items.find((row) => row.id === receipt.receiptId)).toEqual(
        before.items[0],
      );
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

it("separates reading history from confirming a transfer for two owners", async () => {
  const { subject, session } = await walletSessions();
  const rollback = new Error("Discard permissions");
  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      const store = await subject.modules.ecommerce.store.create({
        data: { slug: randomUUID() },
      });
      const { role, subjectsToEcommerceModuleStores } = subject.module;
      const { permission, rolesToPermissions } = role.module;
      async function restricted() {
        const slug = randomUUID();
        const access = await role.create({ data: { slug, title: slug } });
        const owner = await session(slug);
        await subjectsToEcommerceModuleStores.create({
          data: {
            subjectId: owner.id,
            ecommerceModuleStoreId: store.id,
            variant: "owner",
          },
        });
        // A narrower role replaces the full administrator role. Membership
        // alone cannot authorize an HTTP action.
        const memberships =
          await subject.module.subjectsToRoles.assignmentsForAccess(owner.id);
        const admin = memberships.filter((link) => link.roleId !== access.id);
        expect(admin).toHaveLength(1);
        await subject.module.subjectsToRoles.delete({ id: admin[0].id });
        const grant = async (method: string, route: string) => {
          const match = await permission.resolveByRoute({
            permission: { type: "HTTP", route, method },
          });
          if (route.includes("/wallets/")) {
            expect(match.permission?.path).toContain(
              "/stores/" + store.id + "/billing-module/wallets/" + storeWallet,
            );
          }
          if (!match.permission)
            throw new Error("Missing grant for " + method + " " + route);
          await rolesToPermissions.create({
            data: { roleId: access.id, permissionId: match.permission.id },
          });
        };
        return { owner, grant };
      }
      const reader = await restricted(),
        signer = await restricted();
      const { storeWallet } = await workAccounts(
        subject,
        store.id,
        reader.owner.id,
      );
      const path = (owner: Session) =>
        owner.store(store.id) + "/wallets/" + storeWallet;
      const history = (owner: Session) => path(owner) + "/history";
      const confirm = (owner: Session) => path(owner) + "/transfers/confirm";
      for (const { owner, grant } of [reader, signer]) {
        await grant("GET", path(owner));
        await grant("GET", owner.wallets);
      }
      await reader.grant("GET", history(reader.owner));
      await signer.grant("POST", confirm(signer.owner));
      // Replaying the data conversion must preserve both custom access levels.
      await new WalletPermissionsMigration(subject).execute(true);
      for (const { owner } of [reader, signer]) {
        const mayRead = owner === reader.owner;
        const card = await owner.read<IAccountWallet>(path(owner));
        expect(card).not.toHaveProperty("actions");
        expect(card).not.toHaveProperty("receipts");
        expect(await owner.read(owner.wallets)).not.toHaveProperty("receipts");
        expect((await owner.request(history(owner))).status).toBe(
          mayRead ? 200 : 403,
        );
        // The authorized request reaches validation. The other never reaches it.
        expect(
          (
            await owner.request(confirm(owner), "POST", {
              operation: "history",
            })
          ).status,
        ).toBe(mayRead ? 403 : 400);
      }
      throw rollback;
    }),
  ).rejects.toBe(rollback);
}, 120000);
