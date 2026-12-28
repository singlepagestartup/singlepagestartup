/**
 * BDD Suite: Store revenue accounts.
 * Given: two stores that accept payments in the same currency.
 * When: assignments compete or the opening transaction fails.
 * Then: the stores keep separate wallets and a failed opening leaves no partial assignment.
 */
import { Service as CreateStore } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/startup/ecommerce/catalog/store/create";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { Provider as KvProvider } from "@sps/providers-kv";
import { Service as StoreWalletAssignments } from "../../../../startup/ecommerce-module/store/id/billing-module/wallet-assignment/find";
import { Service as CreateStoreRevenueAccount } from "../../../../startup/ecommerce-module/store/id/billing-module/revenue-account/create";
import {
  createAppAssembly,
  withConsistencyDatabase,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { KV_PROVIDER } from "@sps/shared-utils";
import { configureSubjectRecordAccess } from "../../../../../bootstrap";

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) {
    kv.client.disconnect();
  }
});

it("creates a revenue account without granting the creator personal access per store, serializes competing assignments and rolls back a failed opening", async () => {
  const subject = configureSubjectRecordAccess(createAppAssembly());
  const { billing, ecommerce } = subject.modules;
  const assignments = ecommerce.storesToBillingModuleWallets;
  const owners = subject.module.subjectsToBillingModuleWallets;
  const db = getDrizzle({});
  const rollback = new Error("Rollback store revenue accounts fixture");
  const fixtureWalletIds: string[] = [];

  const test = db.transaction((tx) =>
    withConsistencyDatabase(tx, async () => {
      const opening = new CreateStoreRevenueAccount(subject);
      const list = new StoreWalletAssignments(subject);
      const owner = await subject.create({ data: {} });
      const worker = await subject.create({ data: {} });
      async function store(title: string, subjectId = owner.id) {
        return new CreateStore(subject).execute({
          subjectId: subjectId,
          data: { title: { en: title }, adminTitle: title },
        });
      }

      const legacy = await store("Legacy shop");
      const otherLegacy = await store("Other owner's legacy shop", worker.id);
      const first = await store("First shop");
      const second = await store("Second shop");
      await subject.module.subjectsToEcommerceModuleStores.create({
        data: {
          subjectId: worker.id,
          ecommerceModuleStoreId: first.id,
          variant: "crm-worker",
        },
      });
      const currency = await billing.currency.create({
        data: {
          slug: randomUUID(),
          title: "Test settlement currency",
          symbol: "X",
        },
      });
      const alternate = await billing.currency.create({
        data: {
          slug: randomUUID(),
          title: "Alternate settlement currency",
          symbol: "Y",
        },
      });

      const personal = await billing.wallet.create({
        data: { currencyMode: "single", allowedCurrencyIds: [currency.id] },
      });
      fixtureWalletIds.push(personal.id);
      await owners.create({
        data: {
          billingModuleWalletId: personal.id,
          subjectId: owner.id,
          variant: "default",
        },
      });
      const legacyAssignment = await assignments.assign({
        storeId: legacy.id,
        walletId: personal.id,
        role: "revenue",
        currencyId: currency.id,
      });
      const otherLegacyAssignment = await assignments.assign({
        storeId: otherLegacy.id,
        walletId: personal.id,
        role: "revenue",
        currencyId: currency.id,
      });
      await expect(
        list.execute(owner.id, {
          storeId: legacy.id,
        }),
      ).resolves.toEqual([
        {
          id: legacyAssignment.id,
          storeId: legacy.id,
          walletId: personal.id,
          role: "revenue",
          currencyId: currency.id,
          sharedRevenue: true,
        },
      ]);
      await expect(
        list.execute(owner.id, {
          storeId: otherLegacy.id,
        }),
      ).rejects.toThrow("Store ownership required");
      await assignments.endAssignment({ id: otherLegacyAssignment.id });
      await expect(
        list.execute(owner.id, {
          storeId: legacy.id,
        }),
      ).resolves.toEqual([expect.objectContaining({ sharedRevenue: false })]);

      const create = {
        storeId: first.id,
        currencyId: currency.id,
      };
      await expect(
        opening.execute(owner.id, {
          ...create,
          currencyId: randomUUID(),
        }),
      ).rejects.toThrow("Select a settlement currency");
      await expect(opening.execute(worker.id, create)).rejects.toThrow(
        "Store ownership required",
      );
      expect(await assignments.current({ storeId: first.id })).toEqual([]);
      expect(
        (await owners.accessible(owner.id)).map(
          (row) => row.billingModuleWalletId,
        ),
      ).toEqual([personal.id]);

      const created = await opening.execute(owner.id, create);
      await expect(opening.execute(owner.id, create)).resolves.toEqual(created);
      await expect(
        opening.execute(owner.id, {
          ...create,
          storeId: first.id.toUpperCase(),
          currencyId: currency.id.toUpperCase(),
        }),
      ).resolves.toEqual(created);
      await expect(
        opening.execute(owner.id, {
          ...create,
          storeId: legacy.id,
        }),
      ).resolves.toEqual({ id: legacyAssignment.id });
      await opening.execute(owner.id, {
        ...create,
        storeId: second.id,
      });

      const firstAssignments = await assignments.current({
        storeId: first.id,
        role: "revenue",
      });
      const secondAssignments = await assignments.current({
        storeId: second.id,
        role: "revenue",
      });
      expect(firstAssignments).toEqual([
        expect.objectContaining({ currencyId: currency.id }),
      ]);
      expect(created).toEqual({ id: firstAssignments[0].id });
      expect(secondAssignments).toHaveLength(1);
      const [{ walletId: firstWalletId }] = firstAssignments;
      const [{ walletId: secondWalletId }] = secondAssignments;
      fixtureWalletIds.push(firstWalletId, secondWalletId);
      expect(new Set(fixtureWalletIds).size).toBe(3);
      expect(await owners.defaultWallet(owner.id)).toBe(personal.id);
      expect(await owners.forWallet(firstWalletId)).toBeUndefined();
      expect(
        await billing.wallet.findById({ id: firstWalletId }),
      ).toMatchObject({
        currencyMode: "single",
        allowedCurrencyIds: [currency.id],
      });
      await expect(
        list.execute(owner.id, {
          storeId: first.id,
        }),
      ).resolves.toEqual([
        expect.objectContaining({
          walletId: firstWalletId,
          sharedRevenue: false,
        }),
      ]);

      const competing = db.transaction((other) =>
        withConsistencyDatabase(other, async () => {
          await other.execute(sql`set local lock_timeout = '500ms'`);
          return assignments.withAssignmentLocks(
            [
              {
                storeId: first.id.toUpperCase(),
                role: "revenue",
                currencyId: currency.id.toUpperCase(),
              },
            ],
            async () => "entered competing assignment",
          );
        }),
      );
      await expect(competing).rejects.toMatchObject({
        cause: { code: "55P03" },
      });

      const fail = new Error("Assignment failed after inserting its records");
      const assign = assignments.assign.bind(assignments);
      const mock = jest
        .spyOn(assignments, "assign")
        .mockImplementationOnce(async (input) => {
          const row = await assign(input);
          fixtureWalletIds.push(row.walletId);
          throw fail;
        });
      try {
        await expect(
          opening.execute(owner.id, {
            ...create,
            currencyId: alternate.id,
          }),
        ).rejects.toBe(fail);
      } finally {
        mock.mockRestore();
      }
      expect(
        await assignments.current({ storeId: first.id, role: "revenue" }),
      ).toEqual(firstAssignments);
      const rolledBackWallet = fixtureWalletIds.at(-1)!;
      expect(await owners.forWallet(rolledBackWallet)).toBeUndefined();
      expect(
        await billing.wallet.findById({ id: rolledBackWallet }),
      ).toBeUndefined();
      throw rollback;
    }),
  );

  await expect(test).rejects.toBe(rollback);
  for (const id of fixtureWalletIds) {
    expect(await billing.wallet.findById({ id })).toBeUndefined();
  }
});
