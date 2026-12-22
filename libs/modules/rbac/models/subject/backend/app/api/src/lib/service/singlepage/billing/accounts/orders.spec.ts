import { AccountOrders } from "./orders";
import type { AccountServices, WalletAccess } from "./access";

it("dispatches paid work after wallet settlement commits, including a payment retry", async () => {
  const pay = jest.fn(async () => ({ id: "receipt" }));
  const deliverConfirmedWork = jest.fn();
  let locked = false;
  const service = {
    repository: {
      withWalletLocks: async (_: string[], run: () => Promise<unknown>) => {
        locked = true;
        try {
          return await run();
        } finally {
          locked = false;
        }
      },
      withSubjectLock: async (
        _scope: { subjectId: string },
        run: () => Promise<unknown>,
      ) => run(),
    },
    modules: {
      ecommerce: { order: { walletSettlement: { pay }, deliverConfirmedWork } },
    },
  };
  deliverConfirmedWork.mockImplementation(() => expect(locked).toBe(false));
  const orders = new AccountOrders(
    service as unknown as AccountServices,
    { buyer: jest.fn(), wallet: jest.fn() } as unknown as WalletAccess,
    {
      fulfillPaidOrderInTransaction: jest.fn(),
      dispatchPaidEffects: jest.fn(),
    },
  );
  const command = {
    operation: "pay",
    orderId: "order",
    walletId: "wallet",
    currencyId: "USD",
    operationKey: "confirm",
    paymentIntentId: "intent",
  } as const;
  pay.mockRejectedValueOnce(new Error("Insufficient funds"));
  await expect(orders.execute("buyer", command)).rejects.toThrow(
    "Insufficient funds",
  );
  expect(deliverConfirmedWork).not.toHaveBeenCalled();
  const first = await orders.execute("buyer", command);
  expect(await orders.execute("buyer", command)).toEqual(first);
  expect(deliverConfirmedWork.mock.calls).toEqual([["order"], ["order"]]);
});

it("recomputes checkout options without saving quotes and prepares only the selected account", async () => {
  const currencyId = "usd";
  const wallets = ["first", "second", "another-bank"];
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
        storesToBillingModuleWallets: {
          current: async () => [
            { walletId: "shop", ownerId: "merchant", storeId: "bank" },
            {
              walletId: "another-bank",
              ownerId: "buyer",
              storeId: "foreign-bank",
            },
            ...["first", "second"].map((walletId) => ({
              walletId,
              storeId: "bank",
              ownerId: "buyer",
            })),
          ],
        },
        storesToProducts: {
          bank: {
            forStore: async () => [
              {
                offerId: "instrument",
                sku: "transfer",
                quoteCurrencyId: currencyId,
                baseCurrencyId: currencyId,
              },
            ],
          },
        },
        order: {
          walletSettlement: {
            options: async () => ({
              settlementWalletId: "shop",
              settlementOwnerId: "merchant",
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
      {
        walletId: "first",
        totalDebit: "10",
        fees: [],
        bankOffers: [{ offerId: "instrument", sku: "transfer" }],
      },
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
    paymentIntentId: "saved-second",
    walletId: "second",
  });
  expect(writes).toEqual(["second"]);
});

it("allocates a payout only for its recorded issuer and the holder's order", async () => {
  const sources: string[] = [];
  const subject = {
    modules: {
      ecommerce: {
        order: { walletSettlement: {} },
        storesToProducts: {
          bank: {
            acceptedForReceipts: async () =>
              new Map([
                [
                  "paid",
                  {
                    payoutStoreId: "issuer",
                    payoutAssignmentId: "issuer-account",
                  },
                ],
              ]),
          },
        },
        ordersToBillingModuleTransactions: {
          allocate: async () => ({ id: "allocation" }),
        },
      },
      billing: {
        transaction: {
          findByIdReceipt: async () => ({
            id: "paid",
            walletPosting: {
              operationType: "payout",
              purpose: "payout",
              senderWalletId: "issuer-wallet",
              recipientWalletId: "holder-wallet",
            },
          }),
        },
      },
    },
    module: {
      subjectsToBillingModuleWallets: {
        forWallet: async () => ({ subjectId: "holder" }),
      },
      subjectsToEcommerceModuleOrders: {
        find: async (query: {
          params: { filters: { and: { value: string }[] } };
        }) =>
          query.params.filters.and.some(
            (filter) => filter.value === "holder-order",
          )
            ? [{ id: "link" }]
            : [],
      },
    },
  };
  const orders = new AccountOrders(
    subject as unknown as AccountServices,
    {
      store: async () => {},
      buyer: async (id: string, order: string) => {
        if (id !== "holder" || order !== "holder-order")
          throw Error("Purchase is unavailable to the subject");
      },
      wallet: async (_actor: string, id: string) => {
        sources.push(id);
      },
    } as unknown as WalletAccess,
    {
      fulfillPaidOrderInTransaction: async () => undefined,
      dispatchPaidEffects: async () => {},
    },
  );
  const input = {
    operation: "allocate",
    purpose: "payout",
    storeId: "issuer",
    orderId: "holder-order",
    transactionId: "paid",
    amount: "6",
    currencyId: "rub",
  } as const;
  expect(await orders.execute("operator", input)).toEqual({ id: "allocation" });
  expect(sources).toEqual(["issuer-wallet"]);
  await expect(
    orders.execute("operator", { ...input, storeId: "broker" }),
  ).rejects.toThrow("funded by another Store");
  await expect(
    orders.execute("operator", { ...input, orderId: "foreign" }),
  ).rejects.toThrow("unavailable to the subject");
});
