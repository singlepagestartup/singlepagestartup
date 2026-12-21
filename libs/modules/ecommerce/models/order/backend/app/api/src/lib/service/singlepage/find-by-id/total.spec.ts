import type { IOrderLineSelection } from "@sps/ecommerce/relations/orders-to-products/sdk/model";
import { Service } from "./total";
jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  RBAC_SECRET_KEY: "test-secret",
}));
function selectedLine(
  overrides: Partial<IOrderLineSelection> = {},
): IOrderLineSelection {
  const now = new Date("2026-01-01T00:00:00Z");
  return {
    id: "line",
    orderId: "order",
    productId: "product",
    createdAt: now,
    updatedAt: now,
    orderIndex: 0,
    variant: "default",
    quantity: 1,
    destination: {},
    recurrence: "each",
    selectionUpdatedAt: now,
    quoteVersion: null,
    quoteExpiresAt: null,
    className: null,
    offerId: null,
    parentLineId: null,
    ...overrides,
  };
}

function fixture(
  results: Record<
    string,
    {
      totals: { total: number; billingModuleCurrency: { id: string } }[];
      unpriced: unknown[];
    }
  >,
) {
  return new Service(
    { find: async () => [{ id: "price" }] } as any,
    {
      findSelection: async () =>
        Object.keys(results).map((id) => selectedLine({ id })),
      getTotal: async ({ id }: { id: string }) => results[id],
    } as any,
  );
}
it("offers only currencies priced for every product line", async () => {
  const service = fixture({
    first: {
      totals: [
        { total: 10, billingModuleCurrency: { id: "usd" } },
        { total: 100, billingModuleCurrency: { id: "rub" } },
      ],
      unpriced: [],
    },
    second: {
      totals: [{ total: 50, billingModuleCurrency: { id: "rub" } }],
      unpriced: [],
    },
  });
  const result = await service.execute({ id: "order" });
  expect(result.availableCurrencyIds).toEqual(["rub"]);
  expect(result.totals.map((entry) => entry.total)).toEqual([10, 100, 50]);
});
it("does not offer a partially priced currency when one line has no price", async () => {
  const service = fixture({
    first: {
      totals: [{ total: 100, billingModuleCurrency: { id: "rub" } }],
      unpriced: [],
    },
    second: { totals: [], unpriced: [{ productId: "missing" }] },
  });
  const result = await service.execute({ id: "order" });
  expect(result.availableCurrencyIds).toEqual([]);
  expect(result.unpriced).toHaveLength(1);
});

it("passes verified renewal fulfillment context to the offer totals reader", async () => {
  const lines = [
    selectedLine({ id: "main", offerId: "offer", productId: "product" }),
  ];
  const offerTotals = jest.fn().mockResolvedValue({
    totals: [],
    availableCurrencyIds: ["rub"],
    unpriced: [],
  });
  const service = new Service(
    { find: jest.fn() } as any,
    { findSelection: async () => lines, offerTotals } as any,
  );
  const options = { fulfilledLineIds: ["main"] };
  await service.execute({ id: "renewal-cart" }, options);
  expect(offerTotals).toHaveBeenCalledWith(lines, undefined, options);
});
