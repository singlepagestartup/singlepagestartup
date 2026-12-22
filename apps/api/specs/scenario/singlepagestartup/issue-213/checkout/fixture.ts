import { eq } from "drizzle-orm";
import { getDrizzle } from "@sps/shared-backend-database-config";
import { Table as Currency } from "@sps/billing/models/currency/backend/repository/database";
import { Table as Product } from "@sps/ecommerce/models/product/backend/repository/database";
import { Table as Store } from "@sps/ecommerce/models/store/backend/repository/database";
import { Table as Subject } from "@sps/rbac/models/subject/backend/repository/database";
import { cleanScenarioRecords } from "../../../test-utils/cleanup";
import { createCartScenarioFixtures } from "../../issue-152/test-utils/fixtures";
import { anonymousSubject, ok } from "../api";
import { cleanupBuyerOrders } from "../../../test-utils/checkout";
export { orderIds } from "../../../test-utils/checkout";

export async function createCheckoutFixture(primary: URL, unitPrice?: number) {
  const buyer = await anonymousSubject(primary);
  const tasks: Array<() => Promise<unknown>> = [
    () =>
      cleanupBuyerOrders(buyer.id, (id) =>
        ok(primary, {
          method: "DELETE",
          path: `/api/file-storage/files/${id}`,
          operator: true,
        }),
      ),
    () =>
      ok(primary, {
        method: "DELETE",
        path: `/api/rbac/subjects/${buyer.id}`,
        operator: true,
      }),
  ];
  try {
    const product = await createCartScenarioFixtures(unitPrice);
    tasks.push(product.cleanup);
    tasks.push(async () => {
      const db = getDrizzle({});
      const remaining = await Promise.all([
        db.$count(Subject, eq(Subject.id, buyer.id)),
        db.$count(Currency, eq(Currency.id, product.currencyId)),
        db.$count(Store, eq(Store.id, product.storeId)),
        db.$count(Product, eq(Product.id, product.productId)),
      ]);
      if (remaining.some(Boolean))
        throw new Error("Checkout buyer or product fixture is still present");
    });
    return { buyer, product, cleanup: () => cleanScenarioRecords(tasks) };
  } catch (error) {
    await cleanScenarioRecords(tasks);
    throw error;
  }
}
