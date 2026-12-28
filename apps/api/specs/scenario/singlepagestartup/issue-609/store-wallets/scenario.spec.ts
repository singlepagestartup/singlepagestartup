/**
 * BDD Scenario: access follows the store throughout the lifetime of its wallets and products.
 * Given two owners, a worker, a bank, and a store with a revenue wallet
 * When ownership changes while transfers are open, including a period without owners
 * Then only current owners may see or spend the same balance.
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
      expect(items.filter((row) => row.id === posted.receiptId)).toMatchObject([
        { initiatorId: successor.id },
      ]);
      expect(items.find((row) => row.id === receipt.receiptId)).toEqual(
        before.items[0],
      );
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
        const card = await who.read<IAccountWallet>(path(who));
        expect(card.id).toBe(storeWallet);
        expect(card).not.toHaveProperty("actions");
        expect(card).not.toHaveProperty("receipts");
        expect(await who.read(path(who) + "/history")).toMatchObject({
          items: [],
        });
        await who.read(path(who) + "/currency-policy", "PATCH", {
          mode: "multi",
          currencyIds: [usd.id],
        });
        expect(await subjectsToRoles.assignmentsForAccess(who.id)).toEqual([]);
      }
      await members.delete({ id: first.id });
      expect((await owner.request(path(owner) + "/history")).status).toBe(403);
      expect(
        (
          await owner.request(path(owner) + "/currency-policy", "PATCH", {
            mode: "single",
            currencyIds: [usd.id],
          })
        ).status,
      ).toBe(403);
      expect(await other.read(path(other))).toMatchObject({ id: storeWallet });
      expect(
        (await subject.modules.billing.wallet.findById({ id: storeWallet }))
          ?.currencyMode,
      ).toBe("multi");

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
      const create = (who: Session, data: unknown) =>
        who.read<{ product: { id: string }; offer: { id: string } }>(
          shop(who) + "/offers",
          "POST",
          { data },
        );
      const { product, offer } = await create(a, {
        storeId: store.id,
        product: {
          title: { en: "Test" },
          kind: "digital",
          formula: "unit_price * quantity",
        },
        prices,
      });
      const secondSku = await create(b, {
        storeId: store.id,
        productId: product.id,
        prices,
      });
      const link = { storeId: second.id, productId: product.id };
      const response = await seller.request(shop(seller) + "/offers", "POST", {
        data: { ...link, prices },
      });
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
        who.request(shop(who) + "/catalogue-attributes", "POST", {
          data: {
            owner: { type, id },
            key: "test-" + randomUUID(),
            field: "string",
            string: "x",
          },
        });
      expect((await update(b, store.id, "Revised")).status).toBe(200);
      expect((await attribute(b, "product", product.id)).status).toBe(200);
      expect((await attribute(b, "offer", offer.id)).status).toBe(200);
      expect(
        (await attribute(seller, "offer", secondSku.offer.id)).status,
      ).toBe(403);
      expect((await attribute(seller, "product", product.id)).status).toBe(403);
      expect((await update(b, second.id, "Wrong store")).status).toBe(404);
      await members.delete({ id: first.id });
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
          who.path + "/ecommerce-module/catalogue-attributes",
          "POST",
          {
            data: {
              owner: { type: "product", id: item.id },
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
      await grant(other);
      await grant(other, foreign.id);
      const workflows = (actor: Session, storeId = store.id) =>
        actor.path +
        "/ecommerce-module/stores/" +
        storeId +
        "/crm-module/funnels";
      const initial = {
        id: "brief",
        name: "Brief",
        actions: [],
        defaultAssigneeSubjectId: other.id,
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
