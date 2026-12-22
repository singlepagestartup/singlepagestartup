/**
 * BDD Suite: Store revenue accounts.
 * Given: two stores that accept payments in the same currency.
 * When: assignments compete or the opening transaction fails.
 * Then: the stores keep separate wallets and a failed opening leaves no partial assignment.
 */
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { signJwt } from "@sps/backend-utils";
import { Provider as KvProvider } from "@sps/providers-kv";
import type { IWalletCommand } from "@sps/rbac/models/subject/sdk/model";
import {
  createAppAssembly,
  withConsistencyDatabase,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { KV_PROVIDER, RBAC_JWT_SECRET } from "@sps/shared-utils";
import { configureSubjectRecordAccess } from "../../../../../bootstrap";

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) {
    kv.client.disconnect();
  }
});

it("creates an owned revenue account per store, serializes competing assignments and rolls back a failed opening", async () => {
  const subject = configureSubjectRecordAccess(createAppAssembly());
  const { billing, ecommerce } = subject.modules;
  const assignments = ecommerce.storesToBillingModuleWallets;
  const owners = subject.module.subjectsToBillingModuleWallets;
  const db = getDrizzle({});
  const rollback = new Error("Rollback store revenue accounts fixture");
  const fixtureWalletIds: string[] = [];

  const test = db.transaction((tx) =>
    withConsistencyDatabase(tx, async () => {
      async function actor() {
        const row = await subject.create({ data: {} });
        const identity = await subject.module.identity.create({
          data: { email: `${randomUUID()}@example.test` },
        });
        await subject.module.subjectsToIdentities.create({
          data: { subjectId: row.id, identityId: identity.id },
        });
        const token = await signJwt(
          { subjectId: row.id, type: "access", lifetimeInSeconds: 300 },
          RBAC_JWT_SECRET!,
        );
        return { id: row.id, token };
      }

      const owner = await actor();
      const worker = await actor();
      async function store(title: string, subjectId = owner.id) {
        return subject.ecommerceCatalog.mutation({
          subjectId,
          data: {
            entity: "stores",
            method: "POST",
            data: { title: { en: title }, adminTitle: title },
          },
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
        subject.walletAccounts.execute(owner.id, owner.token, {
          operation: "storeAccounts",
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
        subject.walletAccounts.execute(owner.id, owner.token, {
          operation: "storeAccounts",
          storeId: otherLegacy.id,
        }),
      ).rejects.toThrow("Store ownership required");
      await assignments.endAssignment({ id: otherLegacyAssignment.id });
      await expect(
        subject.walletAccounts.execute(owner.id, owner.token, {
          operation: "storeAccounts",
          storeId: legacy.id,
        }),
      ).resolves.toEqual([expect.objectContaining({ sharedRevenue: false })]);

      const create: Extract<
        IWalletCommand,
        { operation: "createStoreRevenueAccount" }
      > = {
        operation: "createStoreRevenueAccount",
        storeId: first.id,
        currencyId: currency.id,
      };
      await expect(
        subject.walletAccounts.execute(owner.id, owner.token, {
          ...create,
          currencyId: randomUUID(),
        }),
      ).rejects.toThrow("Select a settlement currency");
      await expect(
        subject.walletAccounts.execute(worker.id, worker.token, create),
      ).rejects.toThrow("Store ownership required");
      await expect(
        subject.walletAccounts.execute(owner.id, worker.token, create),
      ).rejects.toThrow("A signed-in wallet subject is required");
      expect(await assignments.current({ storeId: first.id })).toEqual([]);
      expect(
        (await owners.accessible(owner.id)).map(
          (row) => row.billingModuleWalletId,
        ),
      ).toEqual([personal.id]);

      const created = await subject.walletAccounts.execute(
        owner.id,
        owner.token,
        create,
      );
      await expect(
        subject.walletAccounts.execute(owner.id, owner.token, create),
      ).resolves.toEqual(created);
      await expect(
        subject.walletAccounts.execute(owner.id, owner.token, {
          ...create,
          storeId: first.id.toUpperCase(),
          currencyId: currency.id.toUpperCase(),
        }),
      ).resolves.toEqual(created);
      await expect(
        subject.walletAccounts.execute(owner.id, owner.token, {
          ...create,
          storeId: legacy.id,
        }),
      ).resolves.toEqual({ id: legacyAssignment.id });
      await subject.walletAccounts.execute(owner.id, owner.token, {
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
      expect(await owners.forWallet(firstWalletId)).toMatchObject({
        subjectId: owner.id,
        variant: "secondary",
        title: `First shop · ${currency.slug.toUpperCase()}`,
      });
      expect(
        await billing.wallet.findById({ id: firstWalletId }),
      ).toMatchObject({
        currencyMode: "single",
        allowedCurrencyIds: [currency.id],
      });
      await expect(
        subject.walletAccounts.execute(owner.id, owner.token, {
          operation: "storeAccounts",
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
          subject.walletAccounts.execute(owner.id, owner.token, {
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
