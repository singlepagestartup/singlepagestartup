import { Service } from "./quantity";
jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  RBAC_SECRET_KEY: "test-secret",
}));

it("counts two wardrobes without increasing the badge for attached delivery and assembly", async () => {
  const service = new Service({
    find: jest.fn().mockResolvedValue([
      { id: "wardrobes", quantity: 2, parentLineId: null },
      { id: "delivery", quantity: 1, parentLineId: "wardrobes" },
      { id: "assembly", quantity: 2, parentLineId: "wardrobes" },
    ]),
  } as any);
  expect(await service.execute({ id: "order" })).toBe(2);
});

it("keeps independent and legacy primary lines, including a standalone service, and reflects removal", async () => {
  let lines = [
    { id: "wardrobes", quantity: 2, parentLineId: undefined },
    { id: "standalone-service", quantity: 3, parentLineId: null },
    { id: "delivery", quantity: 1, parentLineId: "wardrobes" },
  ];
  const service = new Service({ find: jest.fn(async () => lines) } as any);
  expect(await service.execute({ id: "order" })).toBe(5);
  lines = lines.filter(
    (line) => line.id !== "wardrobes" && line.parentLineId !== "wardrobes",
  );
  expect(await service.execute({ id: "order" })).toBe(3);
});

it.each([50_000, 50_001, 10_025])(
  "counts a wallet deposit of %i kopecks once and preserves its charge quantity",
  async (quantity) => {
    const line = Object.freeze({
      offerId: "deposit",
      quantity,
      parentLineId: null,
    });
    const service = new Service({
      find: jest.fn().mockResolvedValue([line]),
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
    { offerId: "deposit", quantity: 50_000 },
    { offerId: "ordinary", quantity: 2 },
    { offerId: "deposit", quantity: 10_025 },
    { offerId: "delivery", quantity: 2, parentLineId: "main" },
    { offerId: null, quantity: 3 },
  ];
  const find = jest.fn().mockResolvedValue([
    { id: "ordinary", settings: {} },
    { id: "deposit", settings: { walletDeposit: true } },
  ]);
  const service = new Service({
    find: jest.fn().mockResolvedValue(lines),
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
    find: jest.fn().mockResolvedValue([
      { offerId: "single", quantity: 1 },
      { offerId: null, quantity: 4 },
      { offerId: "assembly", quantity: 4, parentLineId: "main" },
    ]),
    offers,
  } as any);
  expect(await service.execute({ id: "order" })).toBe(5);
  expect(offers.find).not.toHaveBeenCalled();
});
