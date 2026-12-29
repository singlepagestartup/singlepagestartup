/**
 * BDD Suite: one store per product.
 * Given a store with two SKUs of the same product
 * When a catalogue import or an administrator links that product to a different store
 * Then the conflicting write fails and both original SKUs keep their store.
 */
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import {
  configureRecordAccess,
  createAppAssembly,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
} from "@sps/shared-backend-database-config";
import { createServices } from "@sps/ecommerce/backend/app/api/src/lib/services";
import { Table as Offer } from "@sps/ecommerce/relations/stores-to-products/backend/repository/database";

const assembly = createAppAssembly();
configureRecordAccess({ visibility: async () => () => undefined }, assembly);
const { store, product, storesToProducts: offers } = createServices(assembly);
afterAll(async () => {
  await getPostgresClient().end();
});

it("rejects a second store on insert and update even if the remaining SKU is archived", async () => {
  const rollback = new Error("Discard store and product fixtures");
  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      const first = await store.create({ data: { slug: randomUUID() } });
      const second = await store.create({ data: { slug: randomUUID() } });
      const item = await product.create({ data: { slug: randomUUID() } });
      const link = { storeId: first.id, productId: item.id };
      const one = await offers.create({ data: { ...link, sku: randomUUID() } });
      const two = await offers.create({ data: { ...link, sku: randomUUID() } });
      const database = offers.repository.db;
      const foreign = {
        storeId: second.id,
        productId: item.id,
        sku: randomUUID(),
      };

      // Imports can bypass the service. An API refusal alone would not protect these rows.
      await expect(
        database.transaction(async (tx) => {
          await tx.insert(Offer).values(foreign);
        }),
      ).rejects.toMatchObject({ cause: { code: "23P01" } });

      await expect(
        withConsistencyTransaction(database, () =>
          offers.create({ data: foreign }),
        ),
      ).rejects.toThrow("Conflict error.");
      await offers.delete({ id: one.id });
      await expect(
        withConsistencyTransaction(database, () =>
          offers.update({ id: two.id, data: { storeId: second.id } }),
        ),
      ).rejects.toThrow("Conflict error.");

      const rows = await database
        .select()
        .from(Offer)
        .where(eq(Offer.productId, item.id));
      expect(rows).toHaveLength(2);
      expect(rows).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            ...link,
            id: one.id,
            deletedAt: expect.any(Date),
          }),
          expect.objectContaining({ ...link, id: two.id, deletedAt: null }),
        ]),
      );
      throw rollback;
    }),
  ).rejects.toBe(rollback);
}, 60000);
