import {
  catalogCreateOfferSchema,
  storeProductUpdateSchema,
} from "./ecommerce-catalog";

describe("seller Product classification", () => {
  const prices = [
    { currencyId: "12345678-1234-4234-8234-123456789012", amount: "10" },
  ];

  it("accepts a physical product with a unit price alone", () => {
    const parsed = catalogCreateOfferSchema.parse({
      product: { title: { en: "Example" }, kind: "physical" },
      prices,
    });
    expect(parsed.product).not.toHaveProperty("formula");
    expect(parsed.product).not.toHaveProperty("formulaVersion");
  });

  it("requires a formula for a service and rejects a version on its own", () => {
    const title = { en: "Example" };
    expect(
      catalogCreateOfferSchema.safeParse({
        product: { title, kind: "service" },
        prices,
      }).success,
    ).toBe(false);
    expect(
      catalogCreateOfferSchema.safeParse({
        product: { title, kind: "physical", formulaVersion: "2" },
        prices,
      }).success,
    ).toBe(false);
  });

  it.each([
    { requiresResultAcceptance: true },
    { workTokenPricing: { currencyId: prices[0].currencyId } },
  ])(
    "requires a physical product formula for payment settings %j",
    (settings) => {
      expect(
        catalogCreateOfferSchema.safeParse({
          product: { title: { en: "Example" }, kind: "physical" },
          prices,
          settings,
        }).success,
      ).toBe(false);
    },
  );

  it.each(["tax", "commission", "startup-membership"])(
    "accepts %s when creating a Product with its offer",
    (kind) => {
      const parsed = catalogCreateOfferSchema.parse({
        product: {
          title: { en: "Example" },
          kind,
          formula: "unit_price * quantity",
        },
        prices,
      });
      expect(parsed.product?.kind).toBe(kind);
    },
  );

  it("rejects an empty classification", () => {
    expect(
      catalogCreateOfferSchema.safeParse({
        product: {
          title: { en: "Example" },
          kind: " ",
          formula: "unit_price * quantity",
        },
        prices,
      }).success,
    ).toBe(false);
  });
});

it("rejects duplicate prices for the same UUID written with different letter case", () => {
  const currencyId = "a2345678-1234-4234-8234-123456789012";
  const offerId = "a2345678-1234-4234-8234-123456789013";
  const prices = [
    { currencyId, amount: "10" },
    { currencyId: currencyId.toUpperCase(), amount: "20" },
  ];
  expect(
    catalogCreateOfferSchema.safeParse({ productId: offerId, prices }).success,
  ).toBe(false);
  expect(
    storeProductUpdateSchema.safeParse({
      offer: { id: offerId, newPrices: prices },
    }).success,
  ).toBe(false);
});
