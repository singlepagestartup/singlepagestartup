import { Hono } from "hono";
import { createAppAssembly } from "@sps/shared-backend-api";
import { Service as OrderLineService } from "@sps/ecommerce/relations/orders-to-products/backend/app/api/src/lib/service";
import { serviceBootstrap as lineOffers } from "@sps/ecommerce/relations/orders-to-products-to-stores-to-products/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as lineHierarchy } from "@sps/ecommerce/relations/orders-to-products-to-orders-to-products/backend/app/api/src/lib/bootstrap";
import type { Service } from "../../../../../service";
import { Handler } from ".";

const line = {
  id: "line",
  orderId: "order",
  productId: "product",
  quantity: 1,
};
const offer = {
  id: "association",
  orderLineId: line.id,
  offerId: "offer",
  variant: "selected",
};

function fixture(existingLine: typeof line | null = line) {
  let transaction = false;
  let locked = false;
  const repository = {
    inTransaction: jest.fn(async (run: () => Promise<unknown>) => {
      transaction = true;
      try {
        return await run();
      } finally {
        transaction = false;
        locked = false;
      }
    }),
    lockLine: jest.fn(async (id: string) => {
      expect(transaction).toBe(true);
      expect(id).toBe(line.id);
      locked = true;
    }),
    findFirstByField: jest.fn(async () => {
      expect(transaction && locked).toBe(true);
      return existingLine;
    }),
    updateFirstByField: jest.fn(
      async (_field: string, _id: string, data: object) => {
        expect(transaction && locked).toBe(true);
        return { ...existingLine, ...data };
      },
    ),
  };
  const assembly = createAppAssembly(({ overrideServiceWith }) => {
    overrideServiceWith(
      lineOffers,
      () => ({ find: jest.fn().mockResolvedValue([offer]) }) as never,
    );
    overrideServiceWith(
      lineHierarchy,
      () => ({ find: jest.fn().mockResolvedValue([]) }) as never,
    );
  });
  const ordersToProducts = new OrderLineService(
    repository as never,
    {} as never,
    {} as never,
  ).withAppAssembly(assembly);
  const service = {
    findById: jest.fn(async ({ id }: { id: string }) => ({ id })),
    module: { ordersToProducts },
  } as unknown as Service;
  const handler = new Handler(service);
  const app = new Hono();
  app.patch("/:id/orders-to-products/:orderToProductId", (c, next) =>
    handler.execute(c, next),
  );
  return {
    repository,
    async patch(orderId: string, data: object) {
      const body = new FormData();
      body.set("data", JSON.stringify(data));
      return app.request(`/${orderId}/orders-to-products/${line.id}`, {
        method: "PATCH",
        body,
      });
    },
  };
}

describe("Given the order-specific line update", () => {
  it("returns the selected line and keeps its identity while updating its quantity", async () => {
    const test = fixture();
    const response = await test.patch(line.orderId, { ...line, quantity: 4 });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      data: {
        ...line,
        quantity: 4,
        offerId: offer.offerId,
        parentLineId: null,
      },
    });
    expect(test.repository.updateFirstByField).toHaveBeenCalledWith(
      "id",
      line.id,
      { productId: line.productId, quantity: 4 },
    );
  });

  it("returns not found inside the transaction for a line owned by a different order", async () => {
    const test = fixture();
    const response = await test.patch("other-order", { quantity: 4 });
    expect(response.status).toBe(404);
    expect(test.repository.updateFirstByField).not.toHaveBeenCalled();
  });

  it("returns not found when the scoped line no longer exists", async () => {
    const test = fixture(null);
    const response = await test.patch(line.orderId, { quantity: 4 });
    expect(response.status).toBe(404);
    expect(test.repository.updateFirstByField).not.toHaveBeenCalled();
  });

  it.each([{ orderId: "other-order" }, { id: "other-line" }])(
    "rejects an identity change through the scoped order route",
    async (data) => {
      const test = fixture();
      const response = await test.patch(line.orderId, data);
      expect(response.status).toBe(400);
      expect(test.repository.updateFirstByField).not.toHaveBeenCalled();
    },
  );
});
