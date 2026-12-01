import { WalletSettlement } from "./wallet-settlement";
import type { Service as Order } from "./index";

it("matches a purchased fee to its order line and charges the buyer once", async () => {
  const expiresAt = new Date(Date.now() + 60000).toISOString();
  const charges = [
    { role: "product", lineId: "goods", offerId: "goods-offer", amount: "100" },
    {
      role: "add-on",
      lineId: "commission",
      offerId: "fee-offer",
      providerStoreId: "bank",
      amount: "2",
    },
  ];
  const bankQuote = jest.fn(async ({ quantity }: { quantity: string }) => ({
    quantity,
    expiresAt,
    versionId: "version",
    debit: String(Number(quantity) + 2),
    credit: quantity,
    charges: [
      {
        offerId: "fee-offer",
        payer: "sender",
        currencyId: "rub",
        recipientStoreId: "bank",
        amount: "2",
      },
    ],
  }));
  const order = {
    findById: async () => ({ type: "cart", status: "new" }),
    ordersToBillingModulePaymentIntents: { find: async () => [] },
    repository: { fulfillmentForOrder: async () => undefined },
    work: {
      acceptedCheckout: async () => null,
      walletCheckout: async () => null,
    },
    fulfillmentQuoteOptions: async () => ({}),
    module: {
      ordersToBillingModuleTransactions: { find: async () => [] },
      ordersToProducts: {
        find: async () => [],
        offerSelection: () => ({ offerId: "goods-offer" }),
      },
      product: { findById: async () => ({ type: "one_off" }) },
      storeService: async () => ({
        findById: async () => ({ adminTitle: "Store" }),
      }),
      storesToProducts: {
        findById: async () => ({ storeId: "seller" }),
        quote: async () => ({
          amount: "102",
          version: "goods-version",
          expiresAt,
          charges,
          issues: [],
        }),
        bank: { quote: bankQuote },
      },
      storesToBillingModuleWallets: {
        settlement: async () => ({
          id: "revenue",
          walletId: "merchant-wallet",
        }),
        current: async () => [
          {
            id: "a",
            storeId: "bank",
            walletId: "buyer-wallet",
          },
          {
            id: "b",
            storeId: "bank",
            walletId: "merchant-wallet",
          },
        ],
      },
    },
    modules: {
      billing: {
        wallet: { findById: async () => ({ allowedCurrencyIds: ["rub"] }) },
        currency: { findById: async () => ({ id: "rub", minorUnitDigits: 2 }) },
      },
    },
  };
  const settlement = new WalletSettlement(order as unknown as Order);
  const input = {
    orderId: "order",
    customerId: "buyer",
    payerWalletId: "buyer-wallet",
    currencyId: "rub",
    offerId: "bank-instrument",
  };
  const quote = await settlement.preview(input);
  expect(quote).toMatchObject({
    amount: "102",
    debit: "102",
    credit: "100",
    charges: [{ amount: "2", orderLineId: "commission" }],
  });
  charges[1].amount = "3";
  await expect(settlement.preview(input)).rejects.toThrow("order fee differs");
});

it("rounds cumulative fee refunds from the checkout and rechecks the original revenue wallet on replay", async () => {
  const charges = [
    {
      id: "kept",
      payerWalletId: "buyer",
      recipientWalletId: "bank",
      currencyId: "rub",
      amount: "3",
    },
    {
      id: "returned",
      payerWalletId: "buyer",
      recipientWalletId: "bank",
      currencyId: "rub",
      amount: "0.05",
    },
  ];
  const sale = {
    id: "sale",
    currencyId: "rub",
    walletPosting: {
      operationType: "checkout",
      senderWalletId: "buyer",
      recipientWalletId: "merchant",
      currencyId: "rub",
      currencyPrecisions: { rub: 2 },
      charges,
    },
  };
  const checkout = {
    orderId: "order",
    storeId: "seller",
    charges: [{ refundable: false }, { refundable: true }],
  };
  interface Allocation {
    id: string;
    transactionId: string;
    amount: string;
    purpose: string;
    feeIndex?: number;
    originalAllocationId?: string;
  }
  const rows: Allocation[] = [
    {
      id: "principal",
      transactionId: "sale",
      amount: "10",
      purpose: "purchase",
    },
    {
      id: "fee-a",
      transactionId: "sale",
      amount: "3",
      purpose: "service-fee",
      feeIndex: 0,
    },
    {
      id: "fee-b",
      transactionId: "sale",
      amount: "0.05",
      purpose: "service-fee",
      feeIndex: 1,
    },
  ];
  const posted = new Map<string, { id: string; amount: string }>();
  const post = jest.fn(
    async (input: { operationKey: string; amount: string }) => {
      const receipt = {
        id: "receipt-" + input.operationKey,
        amount: input.amount,
      };
      posted.set(input.operationKey, receipt);
      return receipt;
    },
  );
  const order = {
    repository: {
      withLifecycleLock: async (_id: string, run: () => Promise<unknown>) =>
        run(),
      paidWalletCheckouts: async () => [
        { receiptId: sale.id, terms: checkout },
      ],
    },
    module: {
      ordersToBillingModuleTransactions: {
        find: async () => [...rows],
        allocate: async (entry: Omit<Allocation, "id">) => {
          rows.push({ ...entry, id: "allocation-" + rows.length });
        },
        refundOrigins: async (ids: string[]) =>
          new Map(ids.map((id) => [id, sale.id])),
      },
    },
    modules: {
      billing: {
        transaction: {
          findById: async () => sale,
          walletOperationByKey: async (
            _wallet: string,
            _operation: string,
            key: string,
          ) => posted.get(key),
          postWalletOperation: post,
        },
      },
    },
  };
  const settlement = new WalletSettlement(order as unknown as Order);
  const refund = {
    storeId: "seller",
    orderId: "order",
    transactionId: sale.id,
    amount: "5",
    operationKey: "first",
  };
  const authorized = jest.fn(async (_walletId: string) => {});
  const first = await settlement.refund(refund, authorized);
  expect((await settlement.refund(refund, authorized)).id).toBe(first.id);
  await settlement.refund({ ...refund, operationKey: "second" }, authorized);
  expect(post.mock.calls.map(([input]) => input)).toEqual([
    expect.objectContaining({
      charges: [
        expect.objectContaining({
          currencyId: "rub",
          amount: "0.03",
          payerWalletId: "bank",
          recipientWalletId: "buyer",
        }),
      ],
    }),
    expect.objectContaining({
      charges: [
        expect.objectContaining({
          currencyId: "rub",
          amount: "0.02",
          payerWalletId: "bank",
          recipientWalletId: "buyer",
        }),
      ],
    }),
  ]);
  expect(
    rows
      .filter((row) => row.purpose === "fee-refund")
      .map((row) => [row.originalAllocationId, row.feeIndex]),
  ).toEqual([
    ["fee-b", 0],
    ["fee-b", 0],
  ]);
  expect(authorized.mock.calls).toEqual([
    ["merchant"],
    ["merchant"],
    ["merchant"],
  ]);
  await expect(
    settlement.refund({ ...refund, operationKey: "three" }, authorized),
  ).rejects.toThrow("exceeds");
});

it("shows a seller only its bank payouts and the work receipts authorized for this order", async () => {
  const receipts = ["own-payout", "other-payout", "expense"].map((id) => ({
    id,
    currencyId: "rub",
  }));
  const rows = receipts.map(({ id }) => ({
    id: "allocation-" + id,
    transactionId: id,
    orderId: "order",
    amount: "10",
    purpose: id === "expense" ? "work-expense" : "payout",
    feeIndex: null,
    originalAllocationId: null,
  }));
  const order = {
    repository: { paidWalletCheckouts: async () => [] },
    modules: { billing: { transaction: { find: async () => receipts } } },
    module: {
      storesToProducts: {
        bank: {
          acceptedForReceipts: async () =>
            new Map([
              ["own-payout", { payoutStoreId: "seller" }],
              ["other-payout", { payoutStoreId: "other" }],
            ]),
        },
      },
      ordersToBillingModuleTransactions: {
        find: async () => rows,
        receiptCurrencyId: () => "rub",
      },
    },
    ordersToBillingModulePaymentIntents: { find: async () => [] },
  };
  const settlement = new WalletSettlement(order as unknown as Order);
  const input = {
    orderId: "order",
    sellerStoreId: "seller",
    includeExpenses: true,
  };
  expect(
    (await settlement.history(input)).items.map((item) => item.transactionId),
  ).toEqual(["own-payout"]);
  expect(
    (
      await settlement.history({
        ...input,
        permittedWorkReceiptIds: ["expense"],
      })
    ).items.map((item) => item.transactionId),
  ).toEqual(["own-payout", "expense"]);
});
