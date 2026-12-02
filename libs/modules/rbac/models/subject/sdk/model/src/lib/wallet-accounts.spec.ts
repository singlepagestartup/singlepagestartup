import {
  preferredPersonalWallet,
  type IAccountWallet,
  type IWalletOverview,
} from "./wallet-accounts";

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
  expect(preferredPersonalWallet(data, "buyer")?.id).toBe("personal");
  expect(
    preferredPersonalWallet({ ...data, wallets: [store] }, "buyer"),
  ).toBeUndefined();
});
