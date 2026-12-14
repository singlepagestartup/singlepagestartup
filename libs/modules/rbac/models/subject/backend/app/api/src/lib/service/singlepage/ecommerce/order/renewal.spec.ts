import { Service } from "./renewal";
import { productRolesDigest } from "./product-roles";

function fixture(provider = "stripe") {
  const source: any = {
    id: "source",
    type: "history",
    status: "delivering",
    subscriptionPeriodInvoiceId: "paid",
    subscriptionPeriodEndsAt: new Date(Date.now() + 12 * 60 * 60 * 1000),
  };
  source.subscriptionScheduledEndsAt = source.subscriptionPeriodEndsAt;
  const next: any = {
    id: "next",
    type: "cart",
    status: "new",
    subscriptionSourceOrderId: source.id,
    subscriptionSourceInterval: "day",
  };
  let nextLinks: any[] = [];
  const snapshots = [
    {
      amount: "100",
      currencyId: "usd",
      purchaseType: "subscription",
      charge: { role: "product", recurrence: "each", amount: "100" },
    },
    {
      amount: "20",
      currencyId: "usd",
      purchaseType: "subscription",
      charge: { role: "delivery", recurrence: "each", amount: "20" },
    },
    {
      amount: "9",
      currencyId: "usd",
      purchaseType: "subscription",
      charge: { role: "add-on", recurrence: "first", amount: "9" },
    },
  ];
  const intent: any = {
    id: "contract",
    type: "subscription",
    status: "succeeded",
    amount: 129,
    checkoutMetadata: { email: "buyer@example.com" },
  };
  const service: any = {
    ecommerceModuleOrderAssertAccess: jest.fn(),
    ecommerceModuleOrderRepeat: jest
      .fn()
      .mockResolvedValue({ orderIds: [next.id] }),
    ecommerceOrderCheckout: jest.fn(async () => {
      nextLinks = [{ billingModulePaymentIntentId: "next-intent" }];
    }),
    ecommerceModuleOrderStripePayment: { reconcile: jest.fn() },
    modules: {
      ecommerce: {
        ordersToBillingModuleCurrencies: {
          find: jest
            .fn()
            .mockResolvedValue([{ billingModuleCurrencyId: "usd" }]),
        },
        ordersToProducts: {
          find: jest.fn().mockResolvedValue([
            { id: "line", offerId: "offer", quantity: 1, parentLineId: null },
            {
              id: "delivery",
              offerId: "delivery-offer",
              quantity: 1,
              parentLineId: "line",
            },
          ]),
        },
        storesToProducts: {
          quoteMany: jest
            .fn()
            .mockResolvedValue([{ amount: "120", issues: [] }]),
        },
        order: {
          findById: jest.fn(async ({ id }) =>
            id === source.id ? source : next,
          ),
          find: jest.fn(async ({ params }) =>
            params.filters.and[0].value === source.id ? [next] : [],
          ),
          lockForLifecycle: jest.fn(),
          configureNextPeriod: jest.fn(async ({ startsAt, endsAt }) =>
            Object.assign(next, {
              subscriptionScheduledStartsAt: startsAt,
              subscriptionScheduledEndsAt: endsAt,
            }),
          ),
          update: jest.fn(),
          stopSubscriptionRenewal: jest.fn(),
          fulfillmentQuoteOptions: jest
            .fn()
            .mockResolvedValue({ fulfilledLineIds: [] }),
          ordersToBillingModulePaymentIntents: {
            find: jest.fn(async ({ params }) =>
              params.filters.and[0].value === source.id
                ? snapshots.map((purchaseSnapshot) => ({
                    billingModulePaymentIntentId: intent.id,
                    purchaseSnapshot,
                  }))
                : nextLinks,
            ),
          },
          paymentIntent: {
            schedulesSubscriptionPayments: jest.fn(
              ({ provider }: { provider: string }) => provider === "stripe",
            ),
            findById: jest.fn().mockResolvedValue(intent),
            failUnpaidIntent: jest.fn(),
          },
        },
      },
      billing: {
        paymentIntentsToInvoices: {
          find: jest
            .fn()
            .mockResolvedValue([
              { paymentIntentId: intent.id, invoiceId: "paid" },
            ]),
        },
        invoice: {
          findById: jest
            .fn()
            .mockResolvedValue({ id: "paid", status: "paid", provider }),
          update: jest.fn(),
        },
      },
    },
  };
  const repository = {
    withSubjectLock: jest.fn((_scope, operation) => operation()),
    withWalletLocks: jest.fn((_keys, operation) => operation()),
  };
  const proceed = {
    fulfillPaidOrderInTransaction: jest.fn(),
    dispatchPaidEffects: jest.fn(),
  };
  return {
    source,
    next,
    intent,
    service,
    proceed,
    operation: new Service({ service, repository, proceed }),
    setLinks: (links: any[]) => {
      nextLinks = links;
    },
  };
}

function walletFixture() {
  const f = fixture("wallet");
  f.intent.checkoutMetadata.walletSubscription = {
    digest: productRolesDigest([]),
    roleIds: [],
  };
  f.source.subscriptionPeriodStartsAt = new Date(Date.now() - 86_400_000);
  f.source.subscriptionPeriodEndsAt = new Date(Date.now() - 1000);
  f.source.subscriptionScheduledEndsAt = null;
  f.next.subscriptionSourceInvoiceId = f.source.subscriptionPeriodInvoiceId;
  const charge = {
    offerId: "offer",
    productId: "product",
    storeId: "merchant",
    providerStoreId: "merchant",
    role: "product",
    recurrence: "each",
    quantity: 1,
    amount: "100",
    formula: "unit_price * quantity",
    formulaVersion: "1",
    inputs: { unit_price: "100", quantity: "1" },
  };
  const once = {
    ...charge,
    offerId: "service",
    role: "add-on",
    recurrence: "first",
    amount: "24",
  };
  const recurring = {
    ...charge,
    offerId: "recurring",
    role: "add-on",
    amount: "10",
  };
  const offer = {
    id: f.intent.id,
    interval: "day",
    payerWalletId: "original-wallet",
    recipientWalletId: "merchant-wallet",
    storeId: "merchant",
    currencyId: "usd",
    amount: "134",
    debit: "134",
    credit: "134",
    destination: {},
    charges: [] as any[],
    bank: undefined as any,
    lines: [charge, once, recurring],
  };
  const next = {
    ...offer,
    id: "next-intent",
    amount: "110",
    debit: "110",
    credit: "110",
    lines: [charge, recurring],
  };
  const settlement = {
    paidPurchase: jest.fn().mockResolvedValue({ terms: offer }),
    preview: jest.fn().mockResolvedValue(next),
    prepare: jest.fn().mockResolvedValue(next),
    pay: jest.fn(async (_input, callbacks) => {
      await callbacks.authorize(next);
      await callbacks.onPaid();
    }),
  };
  const ecommerce = f.service.modules.ecommerce;
  ecommerce.order.walletSettlement = settlement;
  ecommerce.order.deliverConfirmedWork = jest.fn();
  ecommerce.ordersToProducts.find.mockResolvedValue([
    { orderId: f.source.id, parentLineId: null, destination: {} },
    { orderId: f.next.id, parentLineId: null, destination: {} },
  ]);
  f.service.module = {
    role: {
      module: {
        rolesToEcommerceModuleProducts: {
          find: jest.fn().mockResolvedValue([]),
        },
      },
    },
    subjectsToEcommerceModuleOrders: {
      find: jest.fn().mockResolvedValue([{ subjectId: "buyer" }]),
    },
    subjectsToBillingModuleWallets: {
      forWallet: jest.fn().mockResolvedValue({ subjectId: "buyer" }),
    },
  };
  f.proceed.fulfillPaidOrderInTransaction.mockResolvedValue({ accepted: true });
  return { ...f, nextTerms: next, payment: offer, settlement };
}

it("keeps first-only services out of the automatic debit and reuses the originally paid wallet and currency", async () => {
  const f = walletFixture();
  await expect(
    f.operation.execute({ subjectId: "buyer", orderId: "source" }),
  ).resolves.toEqual({ orderId: "next" });
  expect(f.settlement.pay).toHaveBeenCalledWith(
    {
      customerId: "buyer",
      payerWalletId: "original-wallet",
      currencyId: "usd",
      operationKey: "subscription-renewal:next",
      orderId: "next",
      paymentIntentId: "next-intent",
    },
    expect.objectContaining({
      authorize: expect.any(Function),
      onPaid: expect.any(Function),
    }),
  );
});

it("requires a fresh confirmation when product access or the configured interval changed", async () => {
  const f = walletFixture();
  const currentRoles =
    f.service.module.role.module.rolesToEcommerceModuleProducts.find;
  currentRoles.mockResolvedValue([
    {
      roleId: "added-role",
      ecommerceModuleProductId: "product",
      variant: "default",
    },
  ]);
  const scope = { subjectId: "buyer", orderId: "source" };
  await expect(f.operation.execute(scope)).resolves.toEqual({
    orderId: "next",
    requiresConfirmation: true,
  });
  currentRoles.mockResolvedValue([]);
  f.nextTerms.interval = "month";
  await expect(f.operation.execute(scope)).resolves.toEqual({
    orderId: "next",
    requiresConfirmation: true,
  });
  expect(f.settlement.pay).not.toHaveBeenCalled();
});

it.each([
  {
    kind: "fixed",
    formula: "fixed_price",
    previous: "5",
    next: "5",
    priorDebit: "139",
    nextDebit: "115",
  },
  {
    kind: "percentage",
    formula: "quantity * rate / 100",
    previous: "6.7",
    next: "5.5",
    priorDebit: "140.7",
    nextDebit: "115.5",
  },
])(
  "projects a republished $kind bank fee with unchanged terms onto recurring lines",
  async (scenario) => {
    const f = walletFixture();
    const bank = {
      versionId: "tariff-version",
      offerId: "bank-offer",
      side: "transfer",
      rate: "1",
      sourcePrecision: 2,
      targetPrecision: 2,
      currencyId: "usd",
      targetCurrencyId: "usd",
      senderAssignmentId: "origin",
      recipientAssignmentId: "destination",
    };
    const fee = {
      kind: scenario.kind,
      formula: scenario.formula,
      value: "5",
      payer: "sender",
      basis: "source",
      refundable: false,
      currencyId: "usd",
      recipientWalletId: "bank-wallet",
      recipientAssignmentId: "bank-recipient",
    };
    Object.assign(f.payment, {
      bank: { ...bank, sourceAmount: "134" },
      debit: scenario.priorDebit,
      charges: [
        { ...fee, id: "old-fee", quantity: "134", amount: scenario.previous },
      ],
    });
    const charge = {
      ...fee,
      id: "new-fee",
      quantity: "110",
      amount: scenario.next,
    };
    Object.assign(f.nextTerms, {
      bank: { ...bank, versionId: "republished-tariff", sourceAmount: "110" },
      debit: scenario.nextDebit,
      charges: [charge],
    });
    const renew = () =>
      f.operation.execute({ subjectId: "buyer", orderId: "source" });
    charge.recipientWalletId = "different-wallet";
    await expect(renew()).resolves.toEqual({
      orderId: "next",
      requiresConfirmation: true,
    });
    expect(f.settlement.pay).not.toHaveBeenCalled();
    charge.recipientWalletId = fee.recipientWalletId;
    await expect(renew()).resolves.toEqual({ orderId: "next" });
    expect(f.settlement.pay).toHaveBeenCalledTimes(1);
  },
);

it("keeps a changed delivery destination for confirmation even at the same price", async () => {
  const f = walletFixture();
  f.payment.destination = { address: "Previously paid address" };
  f.nextTerms.destination = { address: "New delivery address" };
  await expect(
    f.operation.execute({ subjectId: "buyer", orderId: "source" }),
  ).resolves.toEqual({ orderId: "next", requiresConfirmation: true });
  expect(f.settlement.pay).not.toHaveBeenCalled();
});

it("requires confirmation when recurring line terms change at the same gross debit", async () => {
  const f = walletFixture();
  f.nextTerms.lines = f.nextTerms.lines.map((line) => ({
    ...line,
    quantity: 2,
  }));
  await expect(
    f.operation.execute({ subjectId: "buyer", orderId: "source" }),
  ).resolves.toEqual({ orderId: "next", requiresConfirmation: true });
  expect(f.settlement.pay).not.toHaveBeenCalled();
});

it("does not try to collect an older missed successor automatically", async () => {
  const f = walletFixture();
  f.source.subscriptionPeriodEndsAt = new Date(Date.now() - 86_401_000);
  await expect(
    f.operation.execute({ subjectId: "buyer", orderId: "source" }),
  ).resolves.toEqual({ orderId: "next", requiresConfirmation: true });
  expect(f.settlement.prepare).not.toHaveBeenCalled();
});

it.each([
  undefined,
  { payerWalletId: "different-wallet" },
  { currencyId: "eur" },
])(
  "requires confirmation after a different prior payment method (%j)",
  async (different) => {
    const f = walletFixture();
    const parent = {
      ...f.source,
      id: "parent",
      status: "expired",
      subscriptionPeriodInvoiceId: "parent-invoice",
    };
    f.source.subscriptionSourceOrderId = parent.id;
    f.source.subscriptionSourceInvoiceId = parent.subscriptionPeriodInvoiceId;
    f.service.modules.ecommerce.order.findById.mockImplementation(
      async ({ id }) => {
        if (id === f.source.id) {
          return f.source;
        }
        if (id === parent.id) {
          return parent;
        }
        return f.next;
      },
    );
    f.settlement.paidPurchase.mockImplementation(async (id) => {
      if (id === parent.id && !different) {
        return undefined;
      }
      return {
        terms: { ...f.payment, ...(id === parent.id ? different : {}) },
      };
    });
    await expect(
      f.operation.execute({ subjectId: "buyer", orderId: "source" }),
    ).resolves.toEqual({ orderId: "next", requiresConfirmation: true });
    expect(f.settlement.pay).not.toHaveBeenCalled();
  },
);

it("prepares one local Stripe payment and reuses it while reconciling provider receipts", async () => {
  const f = fixture();
  const props = { subjectId: "buyer", orderId: "source" };
  await expect(f.operation.execute(props)).resolves.toEqual({
    orderId: "next",
  });
  await f.operation.execute(props);
  expect(f.service.ecommerceOrderCheckout).toHaveBeenCalledTimes(1);
  expect(f.service.ecommerceOrderCheckout).toHaveBeenCalledWith(
    expect.objectContaining({ provider: "stripe" }),
    {
      deferProviderCheckout: true,
      providerContractPaymentIntentId: "contract",
    },
  );
  expect(
    f.service.ecommerceModuleOrderStripePayment.reconcile,
  ).toHaveBeenCalledTimes(2);
});

it("defers renewal checkout for another provider that owns subscription scheduling", async () => {
  const f = fixture("custom-scheduled");
  f.service.modules.ecommerce.order.paymentIntent.schedulesSubscriptionPayments.mockReturnValue(
    true,
  );
  await f.operation.execute({ subjectId: "buyer", orderId: "source" });
  expect(
    f.service.modules.ecommerce.order.paymentIntent
      .schedulesSubscriptionPayments,
  ).toHaveBeenCalledWith({ provider: "custom-scheduled" });
  expect(f.service.ecommerceOrderCheckout).toHaveBeenCalledWith(
    expect.objectContaining({ provider: "custom-scheduled" }),
    {
      deferProviderCheckout: true,
      providerContractPaymentIntentId: "contract",
    },
  );
  expect(
    f.service.ecommerceModuleOrderStripePayment.reconcile,
  ).toHaveBeenCalledWith({ id: "contract" });
});

it("does not recursively reconcile while resolving a provider receipt", async () => {
  const f = fixture();
  await f.operation.execute(
    { subjectId: "buyer", orderId: "source" },
    { skipProviderReconciliation: true },
  );
  expect(
    f.service.ecommerceModuleOrderStripePayment.reconcile,
  ).not.toHaveBeenCalled();
});

it("requires buyer confirmation when the recurring price changes and stops the scheduled debit", async () => {
  const f = fixture();
  f.service.modules.ecommerce.storesToProducts.quoteMany.mockResolvedValue([
    { amount: "121", issues: [] },
  ]);
  await expect(
    f.operation.execute({ subjectId: "buyer", orderId: "source" }),
  ).resolves.toEqual({ orderId: "next", requiresConfirmation: true });
  expect(f.service.ecommerceOrderCheckout).not.toHaveBeenCalled();
  expect(
    f.service.modules.ecommerce.order.stopSubscriptionRenewal,
  ).toHaveBeenCalledWith({ id: "source" });
});

it("prepares a manual provider invoice through its ordinary checkout", async () => {
  const f = fixture("yookassa");
  await f.operation.execute({ subjectId: "buyer", orderId: "source" });
  expect(f.service.ecommerceOrderCheckout).toHaveBeenCalledWith(
    expect.objectContaining({ provider: "yookassa" }),
    { manualSubscriptionPeriod: true },
  );
  expect(
    f.service.ecommerceModuleOrderStripePayment.reconcile,
  ).not.toHaveBeenCalled();
});

it("does not prepare a canceled, revoked or not-yet-due subscription", async () => {
  const f = fixture();
  f.source.subscriptionPeriodEndsAt = new Date(
    Date.now() + 25 * 60 * 60 * 1000,
  );
  f.source.subscriptionScheduledEndsAt = f.source.subscriptionPeriodEndsAt;
  await f.operation.execute({ subjectId: "buyer", orderId: "source" });
  f.source.subscriptionPeriodEndsAt = new Date(Date.now() + 60_000);
  f.source.status = "requested_cancelation";
  await f.operation.execute({ subjectId: "buyer", orderId: "source" });
  f.source.status = "delivering";
  f.source.subscriptionRevokedAt = new Date();
  await f.operation.execute({ subjectId: "buyer", orderId: "source" });
  expect(f.service.ecommerceModuleOrderRepeat).not.toHaveBeenCalled();
});

it("keeps a manual Stripe subscription period payable without inventing a remote contract", async () => {
  const f = fixture();
  f.intent.type = "one_off";
  await f.operation.execute({ subjectId: "buyer", orderId: "source" });
  expect(f.service.ecommerceOrderCheckout).toHaveBeenCalledWith(
    expect.objectContaining({ provider: "stripe" }),
    { manualSubscriptionPeriod: true },
  );
  expect(
    f.service.ecommerceModuleOrderStripePayment.reconcile,
  ).not.toHaveBeenCalled();
  f.service.modules.ecommerce.storesToProducts.quoteMany.mockResolvedValue([
    { amount: "121", issues: [] },
  ]);
  f.setLinks([]);
  await f.operation.execute({ subjectId: "buyer", orderId: "source" });
  expect(
    f.service.modules.ecommerce.order.stopSubscriptionRenewal,
  ).not.toHaveBeenCalled();
});

it("keeps the original automatic Stripe contract when preparing the third period", async () => {
  const f = fixture();
  f.intent.id = "second-period-intent";
  f.service.modules.billing.paymentIntentsToInvoices.find.mockResolvedValue([
    { paymentIntentId: f.intent.id, invoiceId: "paid" },
  ]);
  f.intent.checkoutMetadata.providerContractPaymentIntentId =
    "original-contract";
  await f.operation.execute({ subjectId: "buyer", orderId: "source" });
  expect(f.service.ecommerceOrderCheckout).toHaveBeenCalledWith(
    expect.anything(),
    {
      deferProviderCheckout: true,
      providerContractPaymentIntentId: "original-contract",
    },
  );
  expect(
    f.service.ecommerceModuleOrderStripePayment.reconcile,
  ).toHaveBeenCalledWith({ id: "original-contract" });
});

it("keeps the provider contract active when preparation fails transiently", async () => {
  const f = fixture();
  f.service.ecommerceModuleOrderRepeat.mockRejectedValueOnce(
    new Error("database unavailable"),
  );
  await expect(
    f.operation.execute({ subjectId: "buyer", orderId: "source" }),
  ).rejects.toThrow("database unavailable");
  expect(
    f.service.modules.ecommerce.order.stopSubscriptionRenewal,
  ).not.toHaveBeenCalled();
  f.service.ecommerceModuleOrderRepeat.mockRejectedValueOnce(
    new Error(
      "Conflict error. Next delivery is unavailable: insufficient_stock",
    ),
  );
  await expect(
    f.operation.execute({ subjectId: "buyer", orderId: "source" }),
  ).rejects.toThrow("insufficient_stock");
  expect(
    f.service.modules.ecommerce.order.stopSubscriptionRenewal,
  ).toHaveBeenCalledTimes(1);
});

it("stops the provider schedule when the original offer closes", async () => {
  const f = fixture();
  f.service.ecommerceModuleOrderRepeat.mockRejectedValueOnce(
    new Error("Conflict error. The original offer is closed to new orders"),
  );
  await expect(
    f.operation.execute({ subjectId: "buyer", orderId: "source" }),
  ).rejects.toThrow("original offer is closed to new orders");
  expect(
    f.service.modules.ecommerce.order.stopSubscriptionRenewal,
  ).toHaveBeenCalledWith({
    id: "source",
  });
});
