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
    ordersToBillingModulePaymentIntents: {
      find: async () => [],
      walletCheckouts: async () => [],
    },
    repository: { fulfillmentForOrder: async () => undefined },
    work: {
      acceptedCheckout: async () => null,
      walletCheckout: async () => null,
    },
    fulfillmentQuoteOptions: async () => ({}),
    module: {
      ordersToBillingModuleTransactions: { findAllocations: async () => [] },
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
    variant: id === "expense" ? "work-expense" : "payout",
    chargeId: null,
    originalAllocationId: null,
  }));
  const order = {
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
        findAllocations: async () => rows,
        receiptCurrencyId: () => "rub",
      },
    },
    ordersToBillingModulePaymentIntents: {
      find: async () => [],
      walletCheckouts: async () => [],
    },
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

it("allocates each paid product and add-on against the same receipt and keeps the separately posted fee out of the principal", () => {
  class InspectSettlement extends WalletSettlement {
    allocationsFor(
      terms: Parameters<WalletSettlement["purchaseAllocations"]>[0],
      amount: string,
    ) {
      return this.purchaseAllocations(terms, amount);
    }
  }
  const settlement = new InspectSettlement({} as Order);
  const lines = [
    { role: "product", lineId: "goods", amount: "100" },
    { role: "delivery", lineId: "delivery", amount: "5" },
    { role: "add-on", lineId: "fee", amount: "2" },
  ];
  const quote = {
    lines,
    charges: [{ payer: "sender", orderLineId: "fee" }],
  } as unknown as Parameters<InspectSettlement["allocationsFor"]>[0];
  expect(settlement.allocationsFor(quote, "105")).toEqual([
    { orderLineId: "goods", amount: "100" },
    { orderLineId: "delivery", amount: "5" },
  ]);
  expect(() => settlement.allocationsFor(quote, "106")).toThrow(
    "posted principal",
  );
});
