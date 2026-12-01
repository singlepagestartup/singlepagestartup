import { AccountOrders } from "./orders";
import type { AccountServices, WalletAccess } from "./access";

it("recomputes checkout options without saving quotes and prepares only the selected account", async () => {
  const currencyId = "usd";
  const wallets = ["first", "second"];
  const reads: string[] = [],
    writes: string[] = [];
  const quote = (walletId: string) => ({
    id: "saved-" + walletId,
    payerWalletId: walletId,
    orderId: "order",
    currencyId,
    amount: "10",
    debit: "10",
    credit: "10",
    charges: [],
    storeTitle: "Shop",
    expiresAt: "2030-01-01T00:00:00Z",
  });
  const service = {
    module: {
      subjectsToBillingModuleWallets: {
        accessible: async () =>
          wallets.map((id) => ({
            billingModuleWalletId: id,
            subjectId: "buyer",
          })),
      },
    },
    modules: {
      billing: {
        wallet: {
          find: async () =>
            wallets.map((id) => ({ id, allowedCurrencyIds: [currencyId] })),
        },
      },
      ecommerce: {
        storesToProducts: {
          bank: { available: async () => [{ offerId: "instrument" }] },
        },
        order: {
          walletSettlement: {
            options: async () => ({
              settlementWalletId: "shop",
              storeId: "store",
              currencyId,
              amount: "10",
              storeTitle: "Shop",
            }),
            preview: async ({ payerWalletId }: { payerWalletId: string }) => {
              reads.push(payerWalletId);
              return quote(payerWalletId);
            },
            prepare: async ({ payerWalletId }: { payerWalletId: string }) => {
              writes.push(payerWalletId);
              return quote(payerWalletId);
            },
          },
        },
      },
    },
  };
  const access = {
    buyer: async () => {},
    wallet: async () => ({ subjectId: "buyer" }),
  };
  const orders = new AccountOrders(
    service as unknown as AccountServices,
    access as unknown as WalletAccess,
    {
      fulfillPaidOrderInTransaction: async () => undefined,
      dispatchPaidEffects: async () => {},
    },
  );
  const read = {
    operation: "checkoutOptions",
    orderId: "order",
    currencyId,
  } as const;
  const first = await orders.execute("buyer", read);
  expect(await orders.execute("buyer", read)).toEqual(first);
  expect(reads).toEqual([]);
  expect(first).toMatchObject({
    wallets: [
      { walletId: "first", totalDebit: "10", fees: [] },
      { walletId: "second", netCredit: "10", fees: [] },
    ],
  });
  await orders.execute("buyer", { ...read, offerId: "instrument" });
  expect(reads).toEqual(["first", "second"]);
  expect(writes).toEqual([]);
  const prepared = await orders.execute("buyer", {
    ...read,
    operation: "preparePayment",
    walletId: "second",
  });
  expect(prepared).toMatchObject({
    quoteId: "saved-second",
    walletId: "second",
  });
  expect(writes).toEqual(["second"]);
});
