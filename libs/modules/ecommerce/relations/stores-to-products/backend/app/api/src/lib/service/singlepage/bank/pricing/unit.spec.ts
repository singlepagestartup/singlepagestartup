import { BankPricing, type IBankPricing } from "./index";
import { BankPricing as StartupBankPricing } from "../../../startup/bank/pricing";
const terms: IBankPricing = {
  fees: [],
  rate: "1",
  side: "transfer",
  sourcePrecision: 2,
  targetPrecision: 2,
  currencyId: "USD",
  targetCurrencyId: "USD",
};
describe("bank offer monetary quantity", () => {
  it("uses Startup amount validation from the inherited pricing operation", () => {
    const amount = jest
      .spyOn(StartupBankPricing, "amount")
      .mockImplementation((_text, precision, zeroAllowed) =>
        BankPricing.amount("2", precision, zeroAllowed),
      );
    try {
      expect(new StartupBankPricing(terms).calculate("1", "debit").debit).toBe(
        "2",
      );
      expect(new BankPricing(terms).calculate("1", "debit").debit).toBe("1");
      expect(amount).toHaveBeenCalledWith("1", terms.sourcePrecision);
    } finally {
      amount.mockRestore();
    }
  });
  it.each([
    ["debit", "sender", "29.6", "29.9", "29.6"],
    ["debit", "recipient", "29.9", "29.9", "29.6"],
    ["credit", "sender", "29.9", "30.2", "29.9"],
    ["credit", "recipient", "30.2", "30.2", "29.9"],
  ] as const)(
    "fixes %s with fee paid by %s",
    (mode, payer, gross, debit, credit) => {
      const price = new BankPricing({
        ...terms,
        fees: [
          {
            kind: "percentage",
            value: "1",
            basis: "source",
            payer,
            refundable: true,
          },
        ],
      });
      expect(price.calculate("29.90", mode)).toMatchObject({
        sourceAmount: gross,
        debit,
        credit,
        charges: [{ amount: "0.3", quantity: gross }],
      });
    },
  );
  it("charges a rounded RUB fee only when the customer buys USD", () => {
    const ask = {
      ...terms,
      side: "ask" as const,
      rate: "87.668",
      currencyId: "rub",
      targetCurrencyId: "usd",
      targetPrecision: 8,
      fees: [
        {
          side: "ask" as const,
          kind: "percentage" as const,
          value: "1",
          basis: "source" as const,
          payer: "sender" as const,
          refundable: false,
        },
      ],
    };
    expect(new BankPricing(ask).calculate("100.50", "principal")).toMatchObject(
      {
        sourceAmount: "100.5",
        debit: "101.51",
        charges: [{ amount: "1.01", currencyId: "rub" }],
      },
    );
    expect(new BankPricing(ask).calculate("10000", "debit")).toMatchObject({
      sourceAmount: "9900.99",
      debit: "10000",
      credit: "112.93733175",
      charges: [{ value: "1", amount: "99.01", quantity: "9900.99" }],
    });
    const bid = {
      ...ask,
      side: "bid" as const,
      rate: "85.932",
      currencyId: "usd",
      targetCurrencyId: "rub",
      sourcePrecision: 8,
      targetPrecision: 2,
    };
    expect(new BankPricing(bid).calculate("1", "principal")).toMatchObject({
      debit: "1",
      credit: "85.93",
      charges: [],
    });
  });
  it.each([0, 2, 8, 18])(
    "preserves one minor unit with %i fractional digits",
    (precision) => {
      const value =
        precision === 0 ? "1" : "0." + "0".repeat(precision - 1) + "1";
      const price = new BankPricing({
        ...terms,
        sourcePrecision: precision,
        targetPrecision: precision,
      });
      expect(price.calculate(value, "debit")).toMatchObject({
        debit: value,
        credit: value,
      });
    },
  );
  it("adds a fee to a 27-significant-digit input exactly", () => {
    const price = new BankPricing({
      ...terms,
      sourcePrecision: 18,
      targetPrecision: 18,
      fees: [
        {
          kind: "fixed",
          value: "0.000000000000000001",
          basis: "source",
          payer: "sender",
          refundable: false,
        },
      ],
    });
    expect(
      price.calculate("123456789.000000000000000001", "credit").debit,
    ).toBe("123456789.000000000000000002");
  });
  it("uses the bank bid or ask for exchange and rejects an unreachable result", () => {
    const termsFX = {
      ...terms,
      side: "bid" as const,
      rate: "90.25",
      targetCurrencyId: "RUB",
    };
    const price = new BankPricing(termsFX);
    expect(price.calculate("10", "debit").credit).toBe("902.5");
    expect(() => price.calculate("0.01", "credit")).toThrow(
      "cannot be settled",
    );
    const inverse = new BankPricing({
      ...termsFX,
      side: "ask",
      currencyId: "RUB",
      targetCurrencyId: "USD",
    });
    expect(inverse.calculate("902.50", "debit").credit).toBe("10");
  });
  it("selects the least debit when several principal amounts round to one credit", () => {
    const price = new BankPricing({
      ...terms,
      side: "bid",
      rate: "0.1",
      targetCurrencyId: "RUB",
    });
    expect(price.calculate("0.01", "credit").debit).toBe("0.1");
    expect(() => price.calculate("0.09", "debit")).toThrow("cannot be settled");
  });
  it("charges the published ask for whole target units in both quote modes", () => {
    const price = new BankPricing({
      ...terms,
      side: "ask",
      rate: "91",
      currencyId: "RUB",
      targetCurrencyId: "USD",
    });
    expect(price.calculate("10", "credit")).toMatchObject({
      debit: "910",
      credit: "10",
    });
    expect(price.calculate("910", "debit")).toMatchObject({
      debit: "910",
      credit: "10",
    });
    expect(price.calculate("909.99", "debit").credit).toBe("9.99");
  });
  it("accounts for independent fee rounding at a shared threshold", () => {
    const fee = {
      kind: "percentage" as const,
      value: "25",
      basis: "target" as const,
      payer: "recipient" as const,
      refundable: false,
    };
    const price = new BankPricing({ ...terms, fees: [fee, fee] });
    expect(price.calculate("0.01", "credit").debit).toBe("0.01");
    expect(price.calculate("0.02", "credit").debit).toBe("0.04");
  });
  it.each(["0", "-1", "1e2", "0.001", "100000000000000000000000000"])(
    "rejects amounts outside the currency range (%s)",
    (value) => {
      expect(() => new BankPricing(terms).calculate(value, "debit")).toThrow();
    },
  );
});
