/**
 * BDD Suite: add-to-cart order currency resolution.
 *
 * Given: a product catalog with price attributes that may or may not be linked to a billing currency.
 * When: the add-to-cart flow resolves the currency an order must be created with.
 * Then: a buyable currency is returned, or the request is rejected before any write happens.
 */

import { Service } from "./resolve-currency";
const NO_PRICE_IN_AVAILABLE_CURRENCY_ERROR =
  "Validation error. Product has no price in an available currency";

const PRICE_ATTRIBUTE_KEY_ID = "attribute-key-price";
const PRODUCT_ID = "product-1";
const DEFAULT_CURRENCY_ID = "currency-default";
const OTHER_CURRENCY_ID = "currency-other";

type ILink = {
  attributeId: string;
  billingModuleCurrencyId?: string;
};

function createTestContext(props?: {
  priceAttributeKeys?: { id: string }[];
  productAttributeIds?: string[];
  priceAttributeIds?: string[];
  currencyLinks?: ILink[];
  defaultCurrencyIds?: string[];
}) {
  const priceAttributeKeys = props?.priceAttributeKeys ?? [
    { id: PRICE_ATTRIBUTE_KEY_ID },
  ];
  const productAttributeIds = props?.productAttributeIds ?? ["attribute-price"];
  const priceAttributeIds = props?.priceAttributeIds ?? productAttributeIds;
  const currencyLinks = props?.currencyLinks ?? [
    {
      attributeId: "attribute-price",
      billingModuleCurrencyId: DEFAULT_CURRENCY_ID,
    },
  ];
  const defaultCurrencyIds = props?.defaultCurrencyIds ?? [DEFAULT_CURRENCY_ID];

  const dependencies = {
    storesToProducts: { quote: jest.fn() },
    attributeKey: {
      find: jest.fn().mockResolvedValue(priceAttributeKeys),
    },
    productsToAttributes: {
      find: jest.fn().mockResolvedValue(
        productAttributeIds.map((attributeId) => ({
          attributeId,
          productId: PRODUCT_ID,
        })),
      ),
    },
    attributeKeysToAttributes: {
      find: jest.fn().mockResolvedValue(
        priceAttributeIds.map((attributeId) => ({
          attributeId,
          attributeKeyId: PRICE_ATTRIBUTE_KEY_ID,
        })),
      ),
    },
    attributesToBillingModuleCurrencies: {
      find: jest.fn().mockResolvedValue(currencyLinks),
    },
    currency: {
      find: jest
        .fn()
        .mockResolvedValue(defaultCurrencyIds.map((id) => ({ id }))),
    },
  };

  return { dependencies, service: new Service(dependencies) };
}

describe("Given: a product without a price in an available currency", () => {
  it.each([
    {
      condition: "price attributes have no currency link",
      context: { currencyLinks: [] },
    },
    {
      condition: "the product has no price attribute",
      context: {
        productAttributeIds: ["attribute-interval"],
        priceAttributeIds: [],
      },
    },
    {
      condition: "no price attribute key is configured",
      context: { priceAttributeKeys: [] },
    },
    {
      condition: "the only currency sits on a non-price attribute",
      context: {
        productAttributeIds: ["attribute-topup"],
        priceAttributeIds: [],
        currencyLinks: [
          {
            attributeId: "attribute-topup",
            billingModuleCurrencyId: DEFAULT_CURRENCY_ID,
          },
        ],
      },
    },
  ])(
    "When: the order currency is resolved and $condition Then: it rejects with the no-price validation error",
    async ({ context }) => {
      const { service } = createTestContext(context);

      await expect(service.execute({ productId: PRODUCT_ID })).rejects.toThrow(
        NO_PRICE_IN_AVAILABLE_CURRENCY_ERROR,
      );
    },
  );
});

describe("Given: a product priced in one or more billing currencies", () => {
  /**
   * BDD Scenario: a currency the product is not priced in is refused.
   *
   * Given: the caller asks for a currency outside the product's price currencies.
   * When: the order currency is resolved.
   * Then: resolution is rejected instead of silently substituting another currency.
   */
  it("When: the requested currency is not one the product is priced in Then: it rejects", async () => {
    const { service } = createTestContext();

    await expect(
      service.execute({
        productId: PRODUCT_ID,
        billingModuleCurrencyId: OTHER_CURRENCY_ID,
      }),
    ).rejects.toThrow(NO_PRICE_IN_AVAILABLE_CURRENCY_ERROR);
  });

  /**
   * BDD Scenario: a requested currency the product is priced in is honoured.
   *
   * Given: the caller asks for one of the product's price currencies.
   * When: the order currency is resolved.
   * Then: that currency is returned without consulting the default currency.
   */
  it("When: the requested currency is one the product is priced in Then: it is returned unchanged", async () => {
    const { service, dependencies } = createTestContext({
      currencyLinks: [
        {
          attributeId: "attribute-price",
          billingModuleCurrencyId: DEFAULT_CURRENCY_ID,
        },
        {
          attributeId: "attribute-price-2",
          billingModuleCurrencyId: OTHER_CURRENCY_ID,
        },
      ],
    });

    await expect(
      service.execute({
        productId: PRODUCT_ID,
        billingModuleCurrencyId: OTHER_CURRENCY_ID,
      }),
    ).resolves.toBe(OTHER_CURRENCY_ID);
    expect(dependencies.currency.find).not.toHaveBeenCalled();
  });

  /**
   * BDD Scenario: the default currency wins when the product offers it.
   *
   * Given: the product is priced in several currencies, one of them the default.
   * When: the order currency is resolved without a requested currency.
   * Then: the default currency is chosen.
   */
  it("When: no currency is requested and the product offers the default Then: the default currency is chosen", async () => {
    const { service } = createTestContext({
      currencyLinks: [
        {
          attributeId: "attribute-price-2",
          billingModuleCurrencyId: OTHER_CURRENCY_ID,
        },
        {
          attributeId: "attribute-price",
          billingModuleCurrencyId: DEFAULT_CURRENCY_ID,
        },
      ],
    });

    await expect(service.execute({ productId: PRODUCT_ID })).resolves.toBe(
      DEFAULT_CURRENCY_ID,
    );
  });

  /**
   * BDD Scenario: the only price currency is used when the default is not offered.
   *
   * Given: the product is priced in a single currency that is not the default.
   * When: the order currency is resolved without a requested currency.
   * Then: that single currency is chosen.
   */
  it("When: the product is not priced in the default currency Then: its own price currency is chosen", async () => {
    const { service } = createTestContext({
      currencyLinks: [
        {
          attributeId: "attribute-price",
          billingModuleCurrencyId: OTHER_CURRENCY_ID,
        },
      ],
    });

    await expect(service.execute({ productId: PRODUCT_ID })).resolves.toBe(
      OTHER_CURRENCY_ID,
    );
  });
});
