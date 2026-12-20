import { randomUUID } from "node:crypto";
import { api as ecommerceModuleOrderApi } from "@sps/ecommerce/models/order/sdk/server";
import { api as ecommerceModuleProductApi } from "@sps/ecommerce/models/product/sdk/server";
import { api as ecommerceModuleOrdersToProductsApi } from "@sps/ecommerce/relations/orders-to-products/sdk/server";

export async function createAdminOrderTableFixture() {
  if (!process.env.RBAC_SECRET_KEY)
    throw new Error("Missing local operator credentials");
  const options = {
    cache: "no-store" as const,
    headers: { "X-RBAC-SECRET-KEY": process.env.RBAC_SECRET_KEY },
  };
  const creation = { params: { publicRead: false }, options };
  const byId = (id: string) => ({
    params: {
      filters: { and: [{ column: "id", method: "eq" as const, value: id }] },
    },
    options,
  });
  const cleanups: (() => Promise<void>)[] = [];
  async function remember<T extends { id: string }>(
    record: T,
    deleteRecord: (id: string) => Promise<unknown>,
    readRecord: (id: string) => Promise<unknown[]>,
  ) {
    cleanups.unshift(async () => {
      await deleteRecord(record.id);
      if ((await readRecord(record.id)).length)
        throw new Error(`Admin fixture remains: ${record.id}`);
    });
    return record;
  }
  async function cleanup() {
    const failures: unknown[] = [];
    for (const remove of cleanups) {
      try {
        await remove();
      } catch (error) {
        failures.push(error);
      }
    }
    if (failures.length)
      throw new AggregateError(
        failures,
        "Admin order table fixture cleanup failed",
      );
  }
  try {
    const id = randomUUID();
    const product = await remember(
      await ecommerceModuleProductApi.create({
        ...creation,
        data: {
          slug: `issue-481-table-${id}`,
          adminTitle: "Issue 481 table fixture",
          title: { en: "Table fixture" },
          variant: "default",
          kind: "digital",
          type: "one_off",
        },
      }),
      (id) => ecommerceModuleProductApi.delete({ id, options }),
      (id) => ecommerceModuleProductApi.find(byId(id)),
    );
    const orders = [];
    for (let index = 0; index < 2; index++) {
      const order = await remember(
        await ecommerceModuleOrderApi.create({
          ...creation,
          data: {
            variant: "default",
            status: "new",
            type: "cart",
            comment: `Issue 481 table ${id} ${index}`,
          },
        }),
        (id) => ecommerceModuleOrderApi.delete({ id, options }),
        (id) => ecommerceModuleOrderApi.find(byId(id)),
      );
      const line = await remember(
        await ecommerceModuleOrdersToProductsApi.create({
          ...creation,
          data: {
            orderId: order.id,
            productId: product.id,
            variant: "default",
            quantity: 1,
            orderIndex: 0,
          },
        }),
        (id) => ecommerceModuleOrdersToProductsApi.delete({ id, options }),
        (id) => ecommerceModuleOrdersToProductsApi.find(byId(id)),
      );
      orders.push({ orderId: order.id, lineId: line.id });
    }
    return { orders, cleanup };
  } catch (error) {
    await cleanup();
    throw error;
  }
}
