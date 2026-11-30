import { TokenTopupRate } from "./token-topup-rate";

function attribute(
  type: string,
  currencyId: string,
  slug: string,
  amount: string,
  variant = "default",
) {
  return {
    variant,
    attributeId: `${slug}-${amount}`,
    attribute: {
      number: amount,
      attributeKeysToAttribute: [{ attributeKey: { type } }],
      attributesToBillingModuleCurrencies: [
        { billingModuleCurrency: { id: currencyId, slug } },
      ],
    },
  };
}

function reader(products: Record<string, ReturnType<typeof attribute>[]>) {
  const rates = Object.entries(products).flatMap(([productId, attrs]) =>
    attrs
      .filter(({ variant }) => variant === "wallet-topup-rate")
      .map((attr) => ({ ...attr, productId })),
  );
  const productsToAttributes = { find: jest.fn().mockResolvedValue(rates) };
  const attributesToBillingModuleCurrencies = {
    find: jest.fn(async ({ params }) => {
      const currencyId = params.filters.and.find(
        ({ column }: { column: string }) =>
          column === "billingModuleCurrencyId",
      ).value;
      return rates.filter(({ attribute }) =>
        attribute.attributesToBillingModuleCurrencies.some(
          (link) => link.billingModuleCurrency.id === currencyId,
        ),
      );
    }),
  };
  const product = {
    findByIdExtended: jest.fn(async ({ id }) => ({
      id,
      productsToAttributes: products[id],
    })),
  };
  return {
    rate: new TokenTopupRate({
      product,
      productsToAttributes,
      attributesToBillingModuleCurrencies,
    } as never),
    productsToAttributes,
  };
}

it("selects the marked credit in the wallet currency independently of the product name or currency slug", async () => {
  const { rate, productsToAttributes } = reader({
    "local-pack": [
      attribute("price", "payment", "usd", "2"),
      attribute("topup", "wallet", "rub", "150", "wallet-topup-rate"),
    ],
    "other-pack": [
      attribute("price", "payment", "usd", "5"),
      attribute("topup", "bonus", "points", "100", "wallet-topup-rate"),
    ],
  });
  await expect(rate.read("wallet")).resolves.toMatchObject({
    topupProductId: "local-pack",
    topupUsd: "2",
    topupTokens: "150",
  });
  expect(productsToAttributes.find).toHaveBeenCalledWith({
    params: {
      filters: {
        and: [{ column: "variant", method: "eq", value: "wallet-topup-rate" }],
      },
    },
  });
  await expect(rate.read("bonus")).resolves.toMatchObject({
    topupProductId: "other-pack",
  });
  await expect(rate.read("unconfigured")).rejects.toThrow(
    "exactly one reference",
  );
});

it("rejects ambiguous references and non-positive conversion amounts", async () => {
  const credit = attribute(
    "topup",
    "wallet",
    "rub",
    "120",
    "wallet-topup-rate",
  );
  const price = attribute("price", "payment", "usd", "5");
  await expect(
    reader({ a: [price, credit], b: [price, credit] }).rate.read("wallet"),
  ).rejects.toThrow("exactly one reference");
  await expect(
    reader({
      a: [attribute("price", "payment", "usd", "0"), credit],
    }).rate.read("wallet"),
  ).rejects.toThrow("positive USD price");
  await expect(
    reader({
      a: [attribute("price", "payment", "usd", "Infinity"), credit],
    }).rate.read("wallet"),
  ).rejects.toThrow("positive USD price");
});
