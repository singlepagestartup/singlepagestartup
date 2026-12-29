/**
 * BDD Suite: order settlements paid from wallets.
 * Given an authenticated buyer and a store with a payout account
 * When a buyer previews, prepares and confirms payment or a seller allocates funds
 * Then payment terms belong to one account and only committed orders reach delivery.
 */
import { Service as ConfirmWalletPayment } from "../../../../startup/billing-module/wallet/id/order/id/payment/confirm";
import { Service as CheckoutWalletOptions } from "../../../../startup/ecommerce-module/order/id/wallet-option";
import { Service as PrepareWalletPayment } from "../../../../startup/billing-module/wallet/id/order/id/payment/prepare";
import { Service as AllocateOrderPayout } from "../../../../startup/ecommerce-module/store/id/order/id/payout-allocation/create";
import { WalletSettlement } from "@sps/ecommerce/models/order/backend/app/api/src/lib/service/singlepage/wallet-settlement";
import type { IWalletPurchaseQuote } from "@sps/ecommerce/models/order/sdk/model";
import type { AccountServices } from "../access";

const lockMemberships = async () => {};
const lockWalletAssignments = async () => {};
const buyerOrders = {
  lockBuyer: async () => {},
  find: async () => [{ subjectId: "buyer" }],
};
const activeOrder = async () => ({ id: "order" });
const proceed = {
  fulfillPaidOrderInTransaction: jest.fn(),
  dispatchPaidEffects: jest.fn(),
};

it("dispatches paid work after wallet settlement commits, including a payment retry", async () => {
  const pay = jest.fn(async () => ({ id: "receipt" }));
  let committedReceipt: unknown;
  let rejectCommit = true;
  const deliveryRequests: { orderId: string; receipt: unknown }[] = [];
  const deliverConfirmedWork = async (orderId: string) => {
    deliveryRequests.push({ orderId, receipt: committedReceipt });
  };
  const service = {
    module: {
      subjectsToEcommerceModuleStores: { lockMemberships },
      subjectsToBillingModuleWallets: {
        accessible: async () => [{ billingModuleWalletId: "wallet" }],
      },
      subjectsToEcommerceModuleOrders: buyerOrders,
    },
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
      billing: { wallet: { find: async () => [{ id: "wallet" }] } },
      ecommerce: {
        storesToBillingModuleWallets: {
          lockWalletAssignments,
          find: async () => [],
        },
        order: {
          findById: activeOrder,
          walletSettlement: { pay },
          deliverConfirmedWork,
        },
        deliverConfirmedWork,
      },
    },
  };
  const orders = new ConfirmWalletPayment(
    service as unknown as AccountServices,
    proceed,
  );
  const command = {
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
  await expect(orders.execute("buyer", command)).rejects.toThrow(
    "Commit failed",
  );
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
  const paymentIntents: { id: string; amount: string; currencyId: string }[] =
    [];
  const checkouts: IWalletPurchaseQuote[] = [];
  const expiresAt = new Date(Date.now() + 60000).toISOString();
  const billing = {
    wallet: {
      find: async () => wallets.map((id) => ({ id })),
      findById: async ({ id }: { id: string }) => ({ id }),
    },
    walletsToCurrencies: {
      currencyIdsByWallet: async (ids: string[]) =>
        new Map(ids.map((id) => [id, [currencyId]])),
      hasCurrency: async (_id: string, id: string) => id === currencyId,
    },
    currency: {
      findById: async () => ({ id: currencyId, minorUnitDigits: 2 }),
    },
  };
  const storesToBillingModuleWallets = {
    find: async () => [],
    settlement: async () => ({ id: "revenue", walletId: "shop" }),
    current: async () => [
      {
        id: "merchant-account",
        walletId: "shop",
        ownerId: "merchant",
        storeId: "bank",
      },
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
      withLifecycleLock: async (_: string, run: () => Promise<unknown>) =>
        run(),
    },
    ordersToBillingModulePaymentIntents: {
      findSelection: async () => [],
      walletCheckouts: async () => [],
      bindWalletCheckout: async (quote: IWalletPurchaseQuote) => {
        checkouts.push(quote);
      },
    },
    paymentIntent: {
      prepareWalletPayment: async (input: {
        amount: string;
        currencyId: string;
      }) => {
        const intent = {
          ...input,
          id: "intent-" + (paymentIntents.length + 1),
        };
        paymentIntents.push(intent);
        return intent;
      },
    },
    module: {
      product: { findById: async () => ({ type: "one_off" }) },
      ordersToProducts: {
        findSelection: async () => [
          { id: "line", productId: "goods", offerId: "goods-offer" },
        ],
        offerSelection: () => ({ lineId: "line", offerId: "goods-offer" }),
      },
      ordersToBillingModuleTransactions: { findAllocations: async () => [] },
      storeService: async () => ({
        findById: async () => ({ adminTitle: "Shop" }),
      }),
      storesToBillingModuleWallets,
      storesToProducts,
    },
    modules: { billing },
  };
  const service = {
    module: {
      subjectsToEcommerceModuleOrders: buyerOrders,
      subjectsToEcommerceModuleStores: { find: async () => [] },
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
          findById: activeOrder,
          walletSettlement: new WalletSettlement(
            order as unknown as ConstructorParameters<
              typeof WalletSettlement
            >[0],
          ),
        },
      },
    },
  };
  const orders = new CheckoutWalletOptions(
    service as unknown as AccountServices,
  );
  const preparation = new PrepareWalletPayment(
    service as unknown as AccountServices,
  );
  const read = {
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
  expect(
    await orders.execute("buyer", { ...read, offerId: "instrument" }),
  ).toMatchObject({
    wallets: ["first", "second"].map((walletId) => ({
      walletId,
      totalDebit: "11",
      netCredit: "10",
      fees: [{ amount: "1", currencyId }],
    })),
  });
  expect(paymentIntents).toEqual([]);
  expect(checkouts).toEqual([]);
  await expect(
    preparation.execute("buyer", {
      ...read,
      walletId: "another-bank",
    }),
  ).rejects.toThrow(
    "Both selected wallets must have active service at the same bank",
  );
  expect(paymentIntents).toEqual([]);
  expect(checkouts).toEqual([]);
  const prepared = await preparation.execute("buyer", {
    ...read,
    walletId: "second",
  });
  expect(prepared).toMatchObject({
    paymentIntentId: "intent-1",
    walletId: "second",
  });
  expect(paymentIntents).toEqual([
    { id: "intent-1", amount: "10", currencyId },
  ]);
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
    repository: {
      withWalletLocks: async (_keys: string[], run: () => Promise<unknown>) =>
        run(),
    },
    modules: {
      ecommerce: {
        store: { find: async () => [{ id: "issuer" }, { id: "broker" }] },
        storesToOrders: { find: async () => [{ orderId: "holder-order" }] },
        storesToBillingModuleWallets: {
          lockWalletAssignments,
          find: async () => [],
          current: async () => [
            {
              id: "issuer-account",
              storeId: "issuer",
              walletId: "issuer-wallet",
              role: "revenue",
              startsAt: new Date(0),
              currencyId: "rub",
            },
          ],
        },
        order: { findById: activeOrder, walletSettlement: {} },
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
        currency: { find: async () => [{ id: "rub" }] },
        walletsToCurrencies: {
          currencyIdsByWallet: async () =>
            new Map([["issuer-wallet", ["rub"]]]),
        },
        wallet: {
          find: async () => [{ id: "issuer-wallet" }, { id: "holder-wallet" }],
        },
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
      subjectsToEcommerceModuleStores: {
        lockMemberships,
        find: async ({
          params,
        }: {
          params: { filters: { and: { value: string }[] } };
        }) =>
          params.filters.and.some((row) => row.value === "operator")
            ? [{ ecommerceModuleStoreId: "issuer" }]
            : [],
      },
      subjectsToBillingModuleWallets: {
        accessible: async (id: string) =>
          id === "holder" ? [{ billingModuleWalletId: "holder-wallet" }] : [],
      },
      subjectsToEcommerceModuleOrders: {
        find: async (query: {
          params: { filters: { and: { value: string }[] } };
        }) =>
          query.params.filters.and.some(
            (filter) => filter.value === "holder-order",
          )
            ? [{ id: "link", subjectId: "holder" }]
            : [],
      },
    },
  };
  const orders = new AllocateOrderPayout(subject as unknown as AccountServices);
  const input = {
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
  ).rejects.toThrow("recipient must be the buyer");
  expect(allocations).toEqual(expected);
  await expect(orders.execute("foreign-operator", input)).rejects.toThrow(
    "Store ownership required",
  );
  expect(allocations).toEqual(expected);
});
