import { AccountOrders } from "./index";
import { WalletSettlement } from "@sps/ecommerce/models/order/backend/app/api/src/lib/service/singlepage/wallet-settlement";
import type { IWalletPurchaseQuote } from "@sps/ecommerce/models/order/sdk/model";
import type { AccountServices, WalletAccess } from "../access";

it("dispatches paid work after wallet settlement commits, including a payment retry", async () => {
  const pay = jest.fn(async () => ({ id: "receipt" }));
  let committedReceipt: unknown;
  let rejectCommit = true;
  const deliveryRequests: { orderId: string; receipt: unknown }[] = [];
  const deliverConfirmedWork = async (orderId: string) => {
    deliveryRequests.push({ orderId, receipt: committedReceipt });
  };
  const service = {
    repository: {
      withWalletLocks: async (_: string[], run: () => Promise<unknown>) => {
        const receipt = await run();
        if (rejectCommit) throw new Error("Commit failed");
        committedReceipt = receipt;
        return receipt;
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
  pay
    .mockRejectedValueOnce(new Error("Insufficient funds"))
    .mockResolvedValueOnce({ id: "rolled-back-receipt" });
  await expect(orders.execute("buyer", command)).rejects.toThrow(
    "Insufficient funds",
  );
  expect(deliveryRequests).toEqual([]);
  await expect(orders.execute("buyer", command)).rejects.toThrow("Commit failed");
  expect(committedReceipt).toBeUndefined();
  expect(deliveryRequests).toEqual([]);

  rejectCommit = false;
  const expected = {
    receiptId: "receipt",
    orderId: "order",
    paymentIntentId: "intent",
  };
  await expect(orders.execute("buyer", command)).resolves.toEqual(expected);
  expect(deliveryRequests).toEqual([
    { orderId: "order", receipt: { id: "receipt" } },
  ]);
  await expect(orders.execute("buyer", command)).resolves.toEqual(expected);
  expect(deliveryRequests).toEqual([
    { orderId: "order", receipt: { id: "receipt" } },
    { orderId: "order", receipt: { id: "receipt" } },
  ]);
});

it("recomputes checkout options without saving quotes and prepares only the selected account", async () => {
  const currencyId = "usd";
  const wallets = ["first", "second", "another-bank"];
  const paymentIntents: { id: string; amount: string; currencyId: string }[] = [];
  const checkouts: IWalletPurchaseQuote[] = [];
  const expiresAt = new Date(Date.now() + 60000).toISOString();
  const billing = {
    wallet: {
      find: async () =>
        wallets.map((id) => ({ id, allowedCurrencyIds: [currencyId] })),
      findById: async () => ({ allowedCurrencyIds: [currencyId] }),
    },
    currency: { findById: async () => ({ id: currencyId, minorUnitDigits: 2 }) },
  };
  const storesToBillingModuleWallets = {
    settlement: async () => ({ id: "revenue", walletId: "shop" }),
    current: async () => [
      { id: "merchant-account", walletId: "shop", ownerId: "merchant", storeId: "bank" },
      {
        id: "foreign-account",
        walletId: "another-bank",
        ownerId: "buyer",
        storeId: "foreign-bank",
      },
      ...["first", "second"].map((walletId) => ({
        id: walletId + "-account",
        walletId,
        storeId: "bank",
        ownerId: "buyer",
      })),
    ],
  };
  const storesToProducts = {
    findById: async () => ({ storeId: "store" }),
    quote: async () => ({
      amount: "10",
      version: "goods-version",
      storeId: "store",
      expiresAt,
      charges: [],
      issues: [],
    }),
    bank: {
      forStore: async () => [
        {
          offerId: "instrument",
          sku: "transfer",
          quoteCurrencyId: currencyId,
          baseCurrencyId: currencyId,
        },
      ],
      quote: async () => ({
        offerId: "instrument",
        versionId: "bank-version",
        expiresAt,
        debit: "11",
        credit: "10",
        charges: [{ amount: "1", currencyId, payer: "sender" }],
      }),
    },
  };
  const order = {
    findById: async () => ({ type: "cart", status: "new" }),
    fulfillmentQuoteOptions: async () => ({}),
    work: {
      invoiceCheckout: async () => null,
      walletCheckout: async () => null,
    },
    repository: {
      fulfillmentForOrder: async () => undefined,
      withLifecycleLock: async (_: string, run: () => Promise<unknown>) => run(),
    },
    ordersToBillingModulePaymentIntents: {
      findSelection: async () => [],
      walletCheckouts: async () => [],
      bindWalletCheckout: async (quote: IWalletPurchaseQuote) => {
        checkouts.push(quote);
      },
    },
    paymentIntent: {
      prepareWalletPayment: async (input: { amount: string; currencyId: string }) => {
        const intent = { ...input, id: "intent-" + (paymentIntents.length + 1) };
        paymentIntents.push(intent);
        return intent;
      },
    },
    module: {
      product: { findById: async () => ({ type: "one_off" }) },
      ordersToProducts: {
        findSelection: async () => [{ id: "line", productId: "goods", offerId: "goods-offer" }],
        offerSelection: () => ({ lineId: "line", offerId: "goods-offer" }),
      },
      ordersToBillingModuleTransactions: { findAllocations: async () => [] },
      storeService: async () => ({ findById: async () => ({ adminTitle: "Shop" }) }),
      storesToBillingModuleWallets,
      storesToProducts,
    },
    modules: { billing },
  };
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
      billing,
      ecommerce: {
        storesToBillingModuleWallets,
        storesToProducts,
        order: {
          walletSettlement: new WalletSettlement(
            order as unknown as ConstructorParameters<typeof WalletSettlement>[0],
          ),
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
  expect(await orders.execute("buyer", { ...read, offerId: "instrument" })).toMatchObject({
    wallets: ["first", "second"].map((walletId) => ({
      walletId,
      totalDebit: "11",
      netCredit: "10",
      fees: [{ amount: "1", currencyId }],
    })),
  });
  expect(paymentIntents).toEqual([]);
  expect(checkouts).toEqual([]);
  await expect(orders.execute("buyer", {
    ...read,
    operation: "preparePayment",
    walletId: "another-bank",
  })).rejects.toThrow("Both selected wallets must have active service at the same bank");
  expect(paymentIntents).toEqual([]);
  expect(checkouts).toEqual([]);
  const prepared = await orders.execute("buyer", {
    ...read,
    operation: "preparePayment",
    walletId: "second",
  });
  expect(prepared).toMatchObject({
    paymentIntentId: "intent-1",
    walletId: "second",
  });
  expect(paymentIntents).toEqual([{ id: "intent-1", amount: "10", currencyId }]);
  expect(checkouts).toMatchObject([
    { id: "intent-1", orderId: "order", payerWalletId: "second" },
  ]);
});

it("allocates a payout only for its recorded issuer and the holder's order", async () => {
  const allocations: {
    id: string;
    purpose: string;
    orderId: string;
    transactionId: string;
    amount: string;
    currencyId: string;
  }[] = [];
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
          allocate: async (entry: Omit<(typeof allocations)[number], "id">) => {
            const row = { ...entry, id: "allocation" };
            allocations.push(row);
            return row;
          },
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
      wallet: async (actor: string, id: string) => {
        if (actor !== "operator" || id !== "issuer-wallet")
          throw Error("Wallet unavailable");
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
  const expected = [
    {
      id: "allocation",
      purpose: "payout",
      orderId: "holder-order",
      transactionId: "paid",
      amount: "6",
      currencyId: "rub",
    },
  ];
  expect(allocations).toEqual(expected);
  await expect(
    orders.execute("operator", { ...input, storeId: "broker" }),
  ).rejects.toThrow("funded by another Store");
  expect(allocations).toEqual(expected);
  await expect(
    orders.execute("operator", { ...input, orderId: "foreign" }),
  ).rejects.toThrow("unavailable to the subject");
  expect(allocations).toEqual(expected);
  await expect(orders.execute("foreign-operator", input)).rejects.toThrow(
    "Wallet unavailable",
  );
  expect(allocations).toEqual(expected);
});
