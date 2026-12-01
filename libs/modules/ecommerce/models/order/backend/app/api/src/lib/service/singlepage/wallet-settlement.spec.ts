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
          ownerId: "merchant",
        }),
        current: async () => [
          {
            id: "a",
            storeId: "bank",
            walletId: "buyer-wallet",
            ownerId: "buyer",
          },
          {
            id: "b",
            storeId: "bank",
            walletId: "merchant-wallet",
            ownerId: "merchant",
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
    actorId: "buyer",
    payerId: "buyer",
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
