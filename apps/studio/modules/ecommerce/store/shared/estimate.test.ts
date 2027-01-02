import { expect, test } from "bun:test";
import { blankOffer, offerPrice } from "./catalog";
import { estimate, pricingError, previewPrice } from "./estimate";

test("service tariffs use decimal arithmetic and the supplied quantities", () => {
  const values = {
    unit_price: "0.1",
    quantity: "3",
    distance_km: "5",
    extra: "2",
  };
  expect(
    estimate("unit_price * quantity + extra * (distance_km - 1)", values),
  ).toBe("8.3");
  expect(estimate("quantity / .5", values)).toBe("6");
  expect(estimate("1 - (-1)", values)).toBe("2");
  expect(estimate("0", values)).toBe("0");
});

test("incomplete or unsafe quotes do not produce a sample price", () => {
  for (const source of [
    "",
    "unit_price / 0",
    "1 / (1 / 0)",
    "missing",
    "(3 * 2",
    "1 - 2",
    "3 5",
    "Math.random()",
    "9".repeat(120),
  ]) {
    expect(estimate(source, { unit_price: "7" })).toBeUndefined();
  }
});

test("a service with a formula needs distinct priced currencies and defined parameters", () => {
  const item = blankOffer("service");
  item.prices = [
    { currency: "RUB", amount: "250" },
    { currency: "USD", amount: "3" },
  ];
  item.formula = "unit_price * pages";
  expect(pricingError(item, true)).toContain("formula");
  expect(pricingError(item, true, { pages: "4" })).toBe("");
  item.prices[1].currency = "RUB";
  expect(pricingError(item, true, { pages: "4" })).toContain("currency");
});

test("exchange quotes validate the pair, spread, expiry and commission", () => {
  const item = blankOffer("exchange");
  item.service = "exchange";
  const price = item.bankPrice;
  price.ask = "95";
  price.bid = "93";
  expect(pricingError(item, true)).toBe("");
  expect(offerPrice(item, true)).toBe("1 USD · 93 / 95 RUB");
  price.quote = "USD";
  expect(pricingError(item, true)).toContain("currencies");
  price.quote = "RUB";
  price.bid = "96";
  expect(pricingError(item, true)).toContain("rates");
  price.bid = "94";
  price.validUntil = "2000-01-01";
  expect(pricingError(item, true)).toContain("future");
  price.validUntil = "";
  price.fees = [
    {
      kind: "percentage",
      value: "101",
      payer: "sender",
      basis: "source",
      side: "bid",
      refundable: false,
    },
  ];
  expect(pricingError(item, true)).toContain("fees");
  price.fees[0].value = "0.5";
  expect(pricingError(item, true)).toBe("");
});

test("fees require a published exchange side and quotes expire within one day", () => {
  const item = blankOffer("exchange");
  item.service = "exchange";
  const price = item.bankPrice;
  price.ask = "95";
  price.fees = [
    {
      kind: "fixed",
      value: "1",
      payer: "sender",
      basis: "source",
      side: "bid",
      refundable: false,
    },
  ];
  expect(pricingError(item, true)).toContain("fees");
  price.bid = "94";
  price.quoteSeconds = "86401";
  expect(pricingError(item, true)).toContain("duration");
  price.quoteSeconds = "86400";
  expect(pricingError(item, true)).toBe("");
});

test("the test calculation identifies bad parameters and never guesses a saved unit price", () => {
  const formula = "unit_price * quantity";
  const values = { unit_price: "100", quantity: "12" };
  expect(previewPrice(formula, values, true).amount).toBe("1200");
  expect(
    previewPrice(formula, { ...values, unit_price: "0" }, true).amount,
  ).toBe("0");
  expect(previewPrice("unit_price / 0", values, true).error).toContain(
    "divide",
  );
  expect(previewPrice("unit_price + unknown", values, true).error).toContain(
    "unknown",
  );
  const item = blankOffer("trial");
  item.formula = formula;
  expect(pricingError(item, true)).toContain("price");
});
