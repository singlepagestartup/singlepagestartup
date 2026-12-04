import { Service } from "./index";
import { Repository } from "../../repository";
import { Configuration } from "../../configuration";
import { providerMinorUnits } from "@sps/backend-utils";

const service = new Service(new Repository(new Configuration()));

it("allows an exact provider after PayKeeper cannot represent a three-place amount", () => {
  const currency = { slug: "bhd", minorUnitDigits: 3 };
  expect(() =>
    providerMinorUnits(
      "1.005",
      service.paymentProviderPrecision("paykeeper", currency),
    ),
  ).toThrow("cannot represent");
  expect(
    providerMinorUnits(
      "1.005",
      service.paymentProviderPrecision("dummy", currency),
    ),
  ).toBe(1005);
  expect(() => service.paymentProviderPrecision("stripe", currency)).toThrow(
    "choose another",
  );
  expect(
    service.paymentProviderPrecision("telegram-star", "telegram-star"),
  ).toBe(0);
  expect(
    providerMinorUnits(
      "12.34",
      service.paymentProviderPrecision("stripe", "usd"),
    ),
  ).toBe(1234);
});

it.each(["usd", "rub"])(
  "settles external card charges in cents regardless of internal %s precision",
  (slug) => {
    const digits = service.paymentProviderPrecision("stripe", {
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
  expect(service.cardInvoiceProvider("payselection-rub")).toBe("payselection");
  expect(service.cardInvoiceProvider("stripe")).toBe("stripe");
});

it("accepts simulated deposits separately from card providers and excludes internal balances", () => {
  expect(service.isWalletDepositPaymentProvider("dummy")).toBe(true);
  expect(service.isCardPaymentProvider("dummy")).toBe(false);
  expect(service.isWalletDepositPaymentProvider("stripe")).toBe(true);
  expect(service.isWalletDepositPaymentProvider("wallet")).toBe(false);
  expect(service.isWalletDepositPaymentProvider(undefined)).toBe(false);
});
