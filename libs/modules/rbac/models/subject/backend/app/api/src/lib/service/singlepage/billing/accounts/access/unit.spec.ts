/**
 * BDD Suite: selecting a debit account.
 * Given an account list containing old merchant links, bank customers and archived wallets
 * When a customer chooses the personal route or a store owner selects a currency
 * Then only a live source in that scope and currency is available.
 */
import { PersonalWallet } from "../../../../startup/billing/accounts/access/personal-wallet";
import { StoreWallet } from "../../../../startup/billing/accounts/access/store-wallet";
import { type AccountServices } from "../../../../startup/billing/accounts/access";

it("keeps a bank customer personal and excludes dormant and former store accounts", async () => {
  const ids = ["bank-customer", "store", "former", "archived", "removed"];
  const subject = {
    module: {
      subjectsToBillingModuleWallets: {
        accessible: async () =>
          ids.map((billingModuleWalletId) => ({
            billingModuleWalletId,
            subjectId: "creator",
          })),
      },
    },
    modules: {
      billing: {
        wallet: {
          find: async () =>
            ids.filter((id) => id !== "removed").map((id) => ({ id })),
        },
      },
      ecommerce: {
        storesToBillingModuleWallets: {
          find: async ({ params }: { params: { deleted?: string } }) =>
            params.deleted === "only"
              ? [{ walletId: "archived", variant: "work-funding" }]
              : [
                  { walletId: "store", variant: "revenue" },
                  { walletId: "bank-customer", variant: "servicing" },
                  {
                    walletId: "former",
                    variant: "bank-settlement",
                    endsAt: new Date(),
                  },
                ],
        },
      },
    },
  } as unknown as AccountServices;
  const personal = new PersonalWallet(subject);
  expect(await personal.read("creator")).toMatchObject([
    { billingModuleWalletId: "bank-customer" },
  ]);
  for (const id of ids.slice(1))
    await expect(personal.check("creator", id)).rejects.toThrow("Permission");
});

it("excludes bank customers, future assignments and inactive endpoints from settlement balances", async () => {
  const assignments = [
    "store",
    "future",
    "closed",
    "unavailable",
    "customer",
    "foreign",
  ].map((walletId) => ({
    walletId,
    storeId: "shop",
    role: walletId === "customer" ? "servicing" : "revenue",
    startsAt: new Date(walletId === "future" ? Date.now() + 86400000 : 0),
    currencyId: walletId === "unavailable" ? "old" : "usd",
  }));
  const service = {
    modules: {
      billing: {
        walletsToCurrencies: {
          currencyIdsByWallet: async () =>
            new Map(
              assignments
                .filter((row) => row.walletId !== "closed")
                .map(({ walletId }) => [
                  walletId,
                  walletId === "foreign" ? ["rub"] : ["usd", "old"],
                ]),
            ),
        },
        currency: { find: async () => [{ id: "usd" }] },
      },
      ecommerce: {
        storesToBillingModuleWallets: { current: async () => assignments },
      },
    },
  } as unknown as AccountServices;
  expect(await new StoreWallet(service).read("shop")).toMatchObject([
    { walletId: "store", currencyId: "usd" },
  ]);
});
