import type {
  IAccountWallet,
  IWalletOverview,
} from "@sps/rbac/models/subject/sdk/model";
import { AccountOverview } from "./overview";

it("opens the customer's bank wallet for RUB deposits and USD payments ahead of historical and merchant accounts", () => {
  const personal: IAccountWallet = {
    id: "personal",
    title: "Personal",
    ownerId: "buyer",
    bank: { id: "bank", title: "Bank" },
    primary: false,
    mode: "multi",
    allowedCurrencyIds: ["rub", "usd"],
    balances: [],
  };
  const legacy = {
    ...personal,
    id: "legacy",
    primary: true,
    bank: null,
    allowedCurrencyIds: ["token"],
  };
  const store = { ...personal, id: "store", ownerId: "merchant" };
  const data: IWalletOverview = {
    wallets: [legacy, store, personal],
    currencies: [
      { id: "rub", code: "RUB", title: "Ruble", precision: 2 },
      { id: "usd", code: "USD", title: "Dollar", precision: 8 },
    ],
    offers: [],
    receipts: [],
  };
  const overview = new AccountOverview({} as never);
  expect(
    overview.preferredPersonalWallet(data.wallets, data.currencies, "buyer")
      ?.id,
  ).toBe("personal");
  expect(
    overview.preferredPersonalWallet([store], data.currencies, "buyer"),
  ).toBeUndefined();
});
