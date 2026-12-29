/**
 * BDD Suite: wallet settlement and receipts.
 * Given: an order includes charges from one or more providers.
 * When: the buyer pays or retries and a seller opens the receipt.
 * Then: each fee is charged once and the seller sees only its own payouts.
 */
import { WalletSettlement } from "./index";
import type { Service as Order } from "../index";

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
      findSelection: async () => [],
      walletCheckouts: async () => [],
    },
    repository: { fulfillmentForOrder: async () => undefined },
    work: {
      invoiceCheckout: async () => null,
      walletCheckout: async () => null,
    },
    fulfillmentQuoteOptions: async () => ({}),
    module: {
      ordersToBillingModuleTransactions: { findAllocations: async () => [] },
      ordersToProducts: {
        findSelection: async () => [],
        offerSelection: () => ({ offerId: "goods-offer" }),
      },
      storeService: async () => ({
        findById: async () => ({ adminTitle: "Store" }),
      }),
      storesToProducts: {
        quote: async () => ({
          storeId: "seller",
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
        wallet: { findById: async ({ id }: { id: string }) => ({ id }) },
        walletsToCurrencies: {
          hasCurrency: async (_id: string, currencyId: string) =>
            currencyId === "rub",
        },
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
    currencyId: "rub",
  }));
  const order = {
    modules: {
      billing: { transaction: { findReceipt: async () => receipts } },
    },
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
        refundOrigins: async () => new Map(),
      },
    },
    ordersToBillingModulePaymentIntents: {
      findSelection: async () => [],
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

it("uses the invoice for the published draft and reuses its wallet attempt after the catalog price changes", async () => {
  const request = {
    orderId: "order",
    customerId: "buyer",
    payerWalletId: "wallet",
    currencyId: "usd",
  };
  const checkout = {
    ...request,
    storeId: "shop",
    taskId: "task",
    fileId: "draft",
    invoiceId: "invoice",
    price: "200",
  };
  const lines = [
    {
      lineId: "line",
      productId: "product",
      offerId: "offer",
      storeId: "shop",
      providerStoreId: "shop",
      role: "product" as const,
      recurrence: "each" as const,
      quantity: 1,
      stockQuantity: null,
      availableQuantity: null,
      amount: "200",
      formula: "unit_price * quantity",
      formulaVersion: "v1",
      inputs: { unit_price: "200", quantity: "1" },
    },
  ];
  let catalogPrice = "250";
  const savedTerms: Awaited<ReturnType<WalletSettlement["prepare"]>>[] = [];
  const payments: {
    id: string;
    invoiceId?: string;
    currencyId: string;
    amount: string;
  }[] = [];
  const order = {
    findById: async () => ({ type: "history", status: "delivering" }),
    ordersToBillingModulePaymentIntents: {
      walletCheckouts: async () =>
        savedTerms.map((terms) => ({
          terms: structuredClone(terms),
          status: "requires_confirmation",
          invoiceId: terms.work?.invoiceId,
        })),
      findSelection: async () => [],
      bindWalletCheckout: async (terms: (typeof savedTerms)[number]) => {
        savedTerms.push(structuredClone(terms));
      },
    },
    repository: {
      withLifecycleLock: (_id: string, run: () => Promise<unknown>) => run(),
      fulfillmentForOrder: async () => ({
        ...checkout,
        kind: "individual-service",
        state: "awaiting-payment",
        files: [{ id: "draft" }],
      }),
    },
    work: {
      invoiceCheckout: async () => ({
        checkout,
        purchaseQuote: { version: "v1", charges: lines },
      }),
      walletCheckout: async () => null,
    },
    fulfillmentQuoteOptions: async () => ({}),
    module: {
      ordersToProducts: {
        findSelection: async () => [
          { id: "line", productId: "product", offerId: "offer", quantity: 1 },
        ],
        offerSelection: () => ({ lineId: "line", offerId: "offer" }),
      },
      ordersToBillingModuleTransactions: { findAllocations: async () => [] },
      storesToProducts: {
        quote: async () => ({
          storeId: "shop",
          amount: catalogPrice,
          version: "catalog-" + catalogPrice,
          expiresAt: new Date(Date.now() + 60_000).toISOString(),
          charges: lines.map((line) => ({
            ...line,
            amount: catalogPrice,
            inputs: { ...line.inputs, unit_price: catalogPrice },
          })),
          issues: [],
        }),
      },
      storesToBillingModuleWallets: {
        settlement: async () => ({ id: "assignment", walletId: "shop-wallet" }),
        current: async () => [
          { id: "buyer-service", storeId: "bank", walletId: "wallet" },
          { id: "shop-service", storeId: "bank", walletId: "shop-wallet" },
        ],
      },
      storeService: async () => ({
        findById: async () => ({ adminTitle: "Shop" }),
      }),
    },
    modules: {
      billing: {
        wallet: { findById: async ({ id }: { id: string }) => ({ id }) },
        walletsToCurrencies: {
          hasCurrency: async (_id: string, currencyId: string) =>
            currencyId === "usd",
        },
        currency: { findById: async () => ({ id: "usd", minorUnitDigits: 2 }) },
      },
    },
    paymentIntent: {
      prepareWalletPayment: async (
        input: Omit<(typeof payments)[number], "id">,
      ) => {
        const payment = { ...input, id: "attempt-" + (payments.length + 1) };
        payments.push(payment);
        return payment;
      },
    },
  };
  const settlement = new WalletSettlement(order as unknown as Order);
  const first = await settlement.prepare(request);
  expect(first).toMatchObject({
    id: "attempt-1",
    amount: "200",
    work: { invoiceId: "invoice", fileId: "draft" },
    offerVersion: "v1",
    lines,
  });
  catalogPrice = "300";
  const retry = new WalletSettlement(order as unknown as Order);
  expect(await retry.prepare(request)).toEqual(first);
  expect(savedTerms).toEqual([first]);
  expect(payments).toEqual([
    { id: "attempt-1", invoiceId: "invoice", currencyId: "usd", amount: "200" },
  ]);
});
