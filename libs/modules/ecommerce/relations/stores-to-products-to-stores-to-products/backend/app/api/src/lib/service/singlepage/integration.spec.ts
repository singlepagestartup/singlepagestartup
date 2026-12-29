/**
 * BDD Suite: a product's delivery service across two SKUs.
 * Given two SKUs at a store and a contractor's offer
 * When the store submits different billing schedules concurrently
 * Then only one schedule survives and both SKUs can use that schedule.
 */
import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import {
  configureRecordAccess,
  createAppAssembly,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { createServices } from "@sps/ecommerce/backend/app/api/src/lib/services";
import { Table as Product } from "@sps/ecommerce/models/product/backend/repository/database";
import { Table as Store } from "@sps/ecommerce/models/store/backend/repository/database";
import { Table as Offer } from "@sps/ecommerce/relations/stores-to-products/backend/repository/database";
import { Table as Link } from "@sps/ecommerce/relations/stores-to-products-to-stores-to-products/backend/repository/database";
import { serviceBootstrap } from "@sps/ecommerce/relations/stores-to-products/backend/app/api/src/lib/bootstrap";
import { Service as Offers } from "@sps/ecommerce/relations/stores-to-products/backend/app/api/src/lib/service";

const db = getDrizzle({});
afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
});

it("uses the project's visible offers and persists one consistent schedule across concurrent writes and retries", async () => {
  const assembly = createAppAssembly();
  configureRecordAccess({ visibility: async () => () => undefined }, assembly);
  const commerce = createServices(assembly);
  const [storeId, contractor] = [randomUUID(), randomUUID()];
  const [productId, serviceId] = [randomUUID(), randomUUID()];
  const [first, second, target] = [randomUUID(), randomUUID(), randomUUID()];
  const links = commerce.storesToProductsToStoresToProducts;
  const delivery = (source: string, recurrence: string) => ({
    data: {
      sourceStoresToProductsId: source,
      targetStoresToProductsId: target,
      variant: "delivery",
      recurrence,
    },
  });
  const saved = () =>
    links.find({
      params: {
        filters: {
          and: [
            { column: "targetStoresToProductsId", method: "eq", value: target },
          ],
        },
      },
    });
  try {
    await db.transaction(async (tx) => {
      await tx
        .insert(Store)
        .values([storeId, contractor].map((id) => ({ id, slug: id })));
      await tx.insert(Product).values([
        { id: productId, kind: "physical", type: "one_off", slug: productId },
        { id: serviceId, kind: "service", type: "one_off", slug: serviceId },
      ]);
      await tx.insert(Offer).values([
        { id: first, storeId, productId, sku: first },
        { id: second, storeId, productId, sku: second },
        { id: target, storeId: contractor, productId: serviceId, sku: target },
      ]);
    });
    class LocalOffers extends Offers {
      override async find(props?: Parameters<Offers["find"]>[0]) {
        return (await super.find(props)).filter(
          (row) => row.storeId === storeId,
        );
      }
    }
    const project = createAppAssembly(({ overrideService }) => {
      overrideService(
        serviceBootstrap,
        new LocalOffers(
          commerce.storesToProducts.repository,
          commerce.storesToProducts.catalog,
          commerce.storesToProducts.reservations,
        ),
      );
    });
    configureRecordAccess({ visibility: async () => () => undefined }, project);
    await expect(
      createServices(project).storesToProductsToStoresToProducts.create(
        delivery(first, "each"),
      ),
    ).rejects.toThrow("Invalid source offer or service");
    expect(await saved()).toHaveLength(0);

    const attempts = await Promise.allSettled([
      links.create(delivery(first, "each")),
      links.create(delivery(second, "first")),
    ]);
    expect(
      attempts.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    expect(
      attempts.find((result) => result.status === "rejected")?.reason,
    ).toMatchObject({
      message: expect.stringContaining("role and recurrence must agree"),
    });
    const rows = await saved();
    expect(rows).toHaveLength(1);
    const [winner] = rows;
    const retry = await links.create(
      delivery(
        winner.sourceStoresToProductsId === first ? second : first,
        winner.recurrence,
      ),
    );
    await expect(
      links.update({
        id: retry.id,
        data: {
          ...retry,
          recurrence: winner.recurrence === "each" ? "first" : "each",
        },
      }),
    ).rejects.toThrow("role and recurrence must agree");
    expect((await saved()).map((link) => link.recurrence)).toEqual([
      winner.recurrence,
      winner.recurrence,
    ]);
  } finally {
    await db.transaction(async (tx) => {
      await tx.delete(Link).where(eq(Link.targetStoresToProductsId, target));
      await tx.delete(Offer).where(inArray(Offer.id, [first, second, target]));
      await tx
        .delete(Product)
        .where(inArray(Product.id, [productId, serviceId]));
      await tx.delete(Store).where(inArray(Store.id, [storeId, contractor]));
    });
  }
});
