import {
  cardInvoiceProvider,
  isCardPaymentProvider,
  isWalletDepositPaymentProvider,
  paymentProviderPrecision,
} from "./index";
import { providerMinorUnits } from "@sps/backend-utils";

it("allows an exact provider after PayKeeper cannot represent a three-place amount", () => {
  const currency = { slug: "bhd", minorUnitDigits: 3 };
  expect(() =>
    providerMinorUnits(
      "1.005",
      paymentProviderPrecision("paykeeper", currency),
    ),
  ).toThrow("cannot represent");
  expect(
    providerMinorUnits("1.005", paymentProviderPrecision("dummy", currency)),
  ).toBe(1005);
  expect(() => paymentProviderPrecision("stripe", currency)).toThrow(
    "choose another",
  );
  expect(paymentProviderPrecision("telegram-star", "telegram-star")).toBe(0);
  expect(
    providerMinorUnits("12.34", paymentProviderPrecision("stripe", "usd")),
  ).toBe(1234);
});

it.each(["usd", "rub"])(
  "settles external card charges in cents regardless of internal %s precision",
  (slug) => {
    const digits = paymentProviderPrecision("stripe", {
      slug,
      minorUnitDigits: 8,
    });
    expect(providerMinorUnits("100.25000000", digits)).toBe(10025);
    expect(() => providerMinorUnits("100.25000001", digits)).toThrow(
      "cannot represent",
    );
  },
);

it("matches regional Payselection checkouts to their confirmed invoice provider", () => {
  expect(cardInvoiceProvider("payselection-rub")).toBe("payselection");
  expect(cardInvoiceProvider("stripe")).toBe("stripe");
});

it("accepts simulated deposits separately from card providers and excludes internal balances", () => {
  expect(isWalletDepositPaymentProvider("dummy")).toBe(true);
  expect(isCardPaymentProvider("dummy")).toBe(false);
  expect(isWalletDepositPaymentProvider("stripe")).toBe(true);
  expect(isWalletDepositPaymentProvider("wallet")).toBe(false);
  expect(isWalletDepositPaymentProvider(undefined)).toBe(false);
});
