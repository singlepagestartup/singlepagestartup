import type { IOrderLineSelection } from "@sps/ecommerce/relations/orders-to-products/sdk/model";
import { Service } from "./index";
import { Service as OrdersToProductsService } from "@sps/ecommerce/relations/orders-to-products/backend/app/api/src/lib/service/singlepage";
import { Service as StoresToProductsService } from "@sps/ecommerce/relations/stores-to-products/backend/app/api/src/lib/service/singlepage";
import type {
  IOfferAttribute,
  IOfferCatalog,
} from "@sps/ecommerce/relations/stores-to-products/backend/app/api/src/lib/service/singlepage/catalog";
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

it("excludes first-only delivery from the order total after verified fulfillment", async () => {
  const currency = { id: "rub", slug: "rub" };
  const price = (number: string): IOfferAttribute => ({
    id: "price",
    key: "price",
    type: "price",
    field: "number",
    number,
    text: undefined,
    formula: null,
    currencyIds: [currency.id],
  });
  const catalog = {
    products: new Map([
      ["product", { id: "product", kind: "physical", type: "subscription" }],
      ["delivery", { id: "delivery", kind: "service", type: "one_off" }],
    ]),
    offers: new Map([
      [
        "offer",
        {
          id: "offer",
          productId: "product",
          storeId: "store",
          variant: "default",
          settings: {},
        },
      ],
      [
        "delivery",
        {
          id: "delivery",
          productId: "delivery",
          storeId: "store",
          variant: "default",
          settings: {},
        },
      ],
    ]),
    links: [
      {
        sourceStoresToProductsId: "offer",
        targetStoresToProductsId: "delivery",
        variant: "delivery",
        recurrence: "first",
      },
    ],
    providers: [],
    currencies: [currency],
    offerAttributes: new Map([
      ["offer", [price("100")]],
      ["delivery", [price("25")]],
    ]),
    productAttributes: new Map<string, IOfferAttribute[]>([
      [
        "product",
        [
          {
            id: "interval",
            key: "interval",
            type: "interval",
            field: "string",
            number: null,
            text: "month",
            formula: null,
            currencyIds: [],
          },
        ],
      ],
      [
        "delivery",
        [
          {
            id: "price_formula",
            key: "price_formula",
            type: "feature",
            field: "formula",
            number: null,
            text: undefined,
            formula: "unit_price * quantity",
            currencyIds: [],
          },
        ],
      ],
    ]),
    storeAttributes: new Map(),
  } as unknown as IOfferCatalog;
  const offers = new StoresToProductsService(
    {} as any,
    {
      catalog: async () => catalog,
      storeAttributes: async (id) => catalog.storeAttributes.get(id) ?? [],
      addressSuggestionsOffer: async () => undefined,
    },
    { reservedQuantities: async () => ({}) },
  );
  const lines = new OrdersToProductsService({} as any, {} as any, offers);
  lines.findSelection = async () => [
    selectedLine({
      id: "main",
      offerId: "offer",
      productId: "product",
      quantity: 1,
      destination: { address: "Test address" },
    }),
  ];
  const service = new Service({} as any, lines);
  const order = { id: "renewal-cart" };

  expect(await service.execute(order)).toEqual({
    totals: [{ total: 125, billingModuleCurrency: currency }],
    availableCurrencyIds: ["rub"],
    unpriced: [],
  });
  expect(await service.execute(order, { fulfilledLineIds: ["main"] })).toEqual({
    totals: [{ total: 100, billingModuleCurrency: currency }],
    availableCurrencyIds: ["rub"],
    unpriced: [],
  });
});
