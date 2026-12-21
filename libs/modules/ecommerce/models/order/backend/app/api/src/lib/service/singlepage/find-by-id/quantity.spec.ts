import type { IOrderLineSelection } from "@sps/ecommerce/relations/orders-to-products/sdk/model";
import { Service } from "./quantity";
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

it("counts two wardrobes without increasing the badge for attached delivery and assembly", async () => {
  const service = new Service({
    findSelection: jest.fn().mockResolvedValue([
      selectedLine({ id: "wardrobes", quantity: 2, parentLineId: null }),
      selectedLine({
        id: "delivery",
        quantity: 1,
        parentLineId: "wardrobes",
      }),
      selectedLine({
        id: "assembly",
        quantity: 2,
        parentLineId: "wardrobes",
      }),
    ]),
  } as any);
  expect(await service.execute({ id: "order" })).toBe(2);
});

it("keeps independent and legacy primary lines, including a standalone service, and reflects removal", async () => {
  let lines = [
    selectedLine({ id: "wardrobes", quantity: 2, parentLineId: undefined }),
    selectedLine({ id: "standalone-service", quantity: 3, parentLineId: null }),
    selectedLine({ id: "delivery", quantity: 1, parentLineId: "wardrobes" }),
  ];
  const service = new Service({
    findSelection: jest.fn(async () => lines),
  } as any);
  expect(await service.execute({ id: "order" })).toBe(5);
  lines = lines.filter(
    (line) => line.id !== "wardrobes" && line.parentLineId !== "wardrobes",
  );
  expect(await service.execute({ id: "order" })).toBe(3);
});

it.each([50_000, 50_001, 10_025])(
  "counts a wallet deposit of %i kopecks once and preserves its charge quantity",
  async (quantity) => {
    const line = Object.freeze(
      selectedLine({
        offerId: "deposit",
        quantity,
        parentLineId: null,
      }),
    );
    const service = new Service({
      findSelection: jest.fn().mockResolvedValue([line]),
      offers: {
        find: jest
          .fn()
          .mockResolvedValue([
            { id: "deposit", settings: { walletDeposit: true } },
          ]),
      },
    } as any);
    expect(await service.execute({ id: "order" })).toBe(1);
    expect(line.quantity).toBe(quantity);
  },
);

it("loads selected primary offers once and counts each deposit separately from ordinary units", async () => {
  const lines = [
    selectedLine({ id: "deposit-a", offerId: "deposit", quantity: 50_000 }),
    selectedLine({ id: "main", offerId: "ordinary", quantity: 2 }),
    selectedLine({ id: "deposit-b", offerId: "deposit", quantity: 10_025 }),
    selectedLine({
      id: "delivery",
      offerId: "delivery",
      quantity: 2,
      parentLineId: "main",
    }),
    selectedLine({ id: "legacy", offerId: null, quantity: 3 }),
  ];
  const find = jest.fn().mockResolvedValue([
    { id: "ordinary", settings: {} },
    { id: "deposit", settings: { walletDeposit: true } },
  ]);
  const service = new Service({
    findSelection: jest.fn().mockResolvedValue(lines),
    offers: { find },
  } as any);
  expect(await service.execute({ id: "order" })).toBe(7);
  expect(find).toHaveBeenCalledTimes(1);
  expect(find).toHaveBeenCalledWith({
    params: {
      filters: {
        and: [
          { column: "id", method: "inArray", value: ["deposit", "ordinary"] },
        ],
      },
    },
  });
});

it("skips the offer lookup for single units, older lines and attached services", async () => {
  const offers = { find: jest.fn() };
  const service = new Service({
    findSelection: jest.fn().mockResolvedValue([
      selectedLine({ id: "main", offerId: "single", quantity: 1 }),
      selectedLine({ id: "legacy", offerId: null, quantity: 4 }),
      selectedLine({
        id: "assembly",
        offerId: "assembly",
        quantity: 4,
        parentLineId: "main",
      }),
    ]),
    offers,
  } as any);
  expect(await service.execute({ id: "order" })).toBe(5);
  expect(offers.find).not.toHaveBeenCalled();
});
