import { Service } from "./index";
import { productRolesDigest } from "../product-roles";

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
          findSelection: jest.fn().mockResolvedValue([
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
            findSelection: jest.fn(async ({ params }) =>
              params.filters.and[0].value === source.id
                ? snapshots.map((purchaseSnapshot) => ({
                    billingModulePaymentIntentId: intent.id,
                    purchaseSnapshot,
                  }))
                : nextLinks,
            ),
          },
          paymentIntent: {
            settlesRenewalOnCheckout: jest.fn(
              ({ provider }: { provider: string }) => provider === "dummy",
            ),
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
    repository,
    proceed,
    operation: new Service({ service, repository, proceed }),
    setLinks: (links: any[]) => {
      nextLinks = links;
    },
  };
}

function localRenewalFixture(provider = "dummy") {
  const f = fixture(provider);
  f.source.subscriptionPeriodStartsAt = new Date(Date.now() - 86_400_000);
  f.source.subscriptionScheduledEndsAt = null;
  f.next.subscriptionSourceInvoiceId = f.source.subscriptionPeriodInvoiceId;
  const owners = jest.fn(async ({ params }) => [
    { subjectId: "buyer", ecommerceModuleOrderId: params.filters.and[0].value },
  ]);
  f.service.module = { subjectsToEcommerceModuleOrders: { find: owners } };
  const order = f.service.modules.ecommerce.order;
  order.walletSettlement = { paidPurchase: jest.fn().mockResolvedValue(null) };
  order.update.mockImplementation(async ({ id, data }) => {
    const target = id === f.source.id ? f.source : f.next;
    return Object.assign(target, data);
  });
  return { ...f, order, owners };
}

it("cancels the buyer's locally renewed subscription while preserving its paid period", async () => {
  const f = localRenewalFixture();
  const props = { subjectId: "buyer", orderId: f.source.id };
  const canceledSource = {
    ...structuredClone(f.source),
    status: "requested_cancelation",
  };
  const canceledSuccessor = {
    ...structuredClone(f.next),
    type: "history",
    status: "canceled",
  };
  await expect(
    f.operation.canCancelLocalRenewal("buyer", f.source),
  ).resolves.toBe(true);
  await expect(f.operation.cancelRenewal(props)).resolves.toEqual({
    orderId: props.orderId,
  });
  expect(f.source).toEqual(canceledSource);
  expect(f.next).toEqual(canceledSuccessor);
  await expect(
    f.operation.canCancelLocalRenewal("buyer", f.source),
  ).resolves.toBe(false);
  await expect(f.operation.cancelRenewal(props)).resolves.toEqual({
    orderId: props.orderId,
  });
  await expect(f.operation.execute(props)).resolves.toEqual({});
  expect(f.source).toEqual(canceledSource);
  expect(f.next).toEqual(canceledSuccessor);
  expect(f.service.ecommerceOrderCheckout).not.toHaveBeenCalled();
});

it.each(["foreign order", "shared order", "managed by Stripe"])(
  "does not offer or execute local cancellation for a %s",
  async (scope) => {
    const f = localRenewalFixture(
      scope === "managed by Stripe" ? "stripe" : "dummy",
    );
    if (scope === "shared order") {
      f.owners.mockResolvedValue([
        { subjectId: "buyer", ecommerceModuleOrderId: f.source.id },
        { subjectId: "another-buyer", ecommerceModuleOrderId: f.source.id },
      ]);
    }
    const subjectId = scope === "foreign order" ? "another-buyer" : "buyer";
    const sourceBefore = structuredClone(f.source);
    const successorBefore = structuredClone(f.next);
    await expect(
      f.operation.canCancelLocalRenewal(subjectId, f.source),
    ).resolves.toBe(false);
    await expect(
      f.operation.cancelRenewal({ subjectId, orderId: f.source.id }),
    ).rejects.toThrow("Subscription renewal is unavailable to the subject");
    expect(f.source).toEqual(sourceBefore);
    expect(f.next).toEqual(successorBefore);
    expect(f.order.stopSubscriptionRenewal).not.toHaveBeenCalled();
  },
);

it.each(["stripe", "payselection", "telegram-star", "unknown"])(
  "does not advertise automatic renewal for a manual %s checkout",
  async (provider) => {
    const f = localRenewalFixture(provider);
    f.intent.type = "one_off";
    const sourceBefore = structuredClone(f.source);
    const successorBefore = structuredClone(f.next);
    await expect(
      f.operation.canCancelLocalRenewal("buyer", f.source),
    ).resolves.toBe(false);
    await expect(
      f.operation.cancelRenewal({ subjectId: "buyer", orderId: f.source.id }),
    ).rejects.toThrow("Subscription renewal is unavailable");
    expect(f.source).toEqual(sourceBefore);
    expect(f.next).toEqual(successorBefore);
  },
);

it.each(["unpaid", "order lock", "payment lock"])(
  "cancels an unpaid successor unless settlement wins during lock acquisition (%s)",
  async (settlement) => {
    const f = localRenewalFixture();
    const attempt = {
      id: "next-intent",
      status: "requires_payment_method",
      checkoutProvider: "dummy",
      checkoutDispatchState: "prepared",
    };
    const invoice = { id: "next-invoice", status: "open", provider: "dummy" };
    f.next.status = "paying";
    const successorBefore = structuredClone(f.next);
    f.setLinks([{ billingModulePaymentIntentId: attempt.id }]);
    const payment = f.order.paymentIntent;
    payment.findById.mockImplementation(async ({ id }) =>
      id === attempt.id ? { ...attempt } : f.intent,
    );
    payment.update = jest.fn(async ({ id, data }) => {
      if (id === attempt.id) Object.assign(attempt, data);
    });
    const statesAtSettlement: {
      paymentStatus: string;
      invoiceStatus: string;
    }[] = [];
    const settle = () => {
      statesAtSettlement.push({
        paymentStatus: attempt.status,
        invoiceStatus: invoice.status,
      });
      attempt.status = "succeeded";
      invoice.status = "paid";
    };
    f.order.lockForLifecycle.mockImplementation(async ({ id }) => {
      if (id === f.next.id && settlement === "order lock") settle();
    });
    Object.assign(payment, {
      withPaymentIntentLocks: async (
        ids: string[],
        run: () => Promise<unknown>,
      ) => {
        if (ids.includes(attempt.id) && settlement === "payment lock") settle();
        return run();
      },
    });
    const billing = f.service.modules.billing;
    billing.paymentIntentsToInvoices.find.mockImplementation(
      async ({ params }) => {
        if (params.filters.and[0].value === attempt.id) {
          return [{ paymentIntentId: attempt.id, invoiceId: "next-invoice" }];
        }
        return [{ paymentIntentId: f.intent.id, invoiceId: "paid" }];
      },
    );
    billing.invoice.findById.mockImplementation(async ({ id }) =>
      id === invoice.id
        ? { ...invoice }
        : { id, status: "paid", provider: "dummy" },
    );
    billing.invoice.update.mockImplementation(async ({ id, data }) => {
      if (id === invoice.id) Object.assign(invoice, data);
    });
    const cancellation = f.operation.cancelRenewal({
      subjectId: "buyer",
      orderId: f.source.id,
    });
    if (settlement === "unpaid") {
      await expect(cancellation).resolves.toEqual({ orderId: f.source.id });
      expect(f.next).toEqual({
        ...successorBefore,
        type: "history",
        status: "canceled",
      });
      expect(attempt.status).toBe("canceled");
      expect(invoice.status).toBe("void");
    } else {
      await expect(cancellation).rejects.toThrow(
        "The next subscription payment is being reconciled",
      );
      expect(statesAtSettlement).toEqual([
        { paymentStatus: "requires_payment_method", invoiceStatus: "open" },
      ]);
      expect(f.next).toEqual(successorBefore);
      expect(attempt.status).toBe("succeeded");
      expect(invoice.status).toBe("paid");
    }
  },
);

it.each([
  ["dummy", "requested_cancelation"],
  ["stripe", "delivering"],
])("preserves a paid successor period from %s", async (provider, status) => {
  const f = localRenewalFixture();
  const attempt = {
    id: "next-intent",
    status: "succeeded",
    type: "subscription",
    checkoutProvider: provider,
  };
  const date = f.source.subscriptionPeriodEndsAt;
  f.next.type = "history";
  f.next.status = "delivering";
  f.next.subscriptionPeriodInvoiceId = "next-invoice";
  f.next.subscriptionPeriodEndsAt = date;
  f.setLinks([{ billingModulePaymentIntentId: attempt.id }]);
  const payment = f.order.paymentIntent;
  payment.findById.mockImplementation(async ({ id }) =>
    id === attempt.id ? attempt : f.intent,
  );
  const billing = f.service.modules.billing;
  billing.paymentIntentsToInvoices.find.mockImplementation(
    async ({ params }) => {
      if (params.filters.and[0].value === "next-invoice") {
        return [{ paymentIntentId: attempt.id, invoiceId: "next-invoice" }];
      }
      return [{ paymentIntentId: f.intent.id, invoiceId: "paid" }];
    },
  );
  const invoices = [
    { id: "paid", status: "paid", provider: "dummy" },
    { id: "next-invoice", status: "paid", provider },
  ];
  const paidInvoices = structuredClone(invoices);
  billing.invoice.findById.mockImplementation(async ({ id }) =>
    invoices.find((invoice) => invoice.id === id),
  );
  billing.invoice.update.mockImplementation(async ({ id, data }) => {
    Object.assign(
      invoices.find((invoice) => invoice.id === id)!,
      data,
    );
  });
  f.order.stopSubscriptionRenewal.mockRejectedValue(
    new Error("Provider renewal cancellation is unavailable"),
  );
  const sourceBefore = structuredClone(f.source);
  const successorBefore = structuredClone(f.next);
  await expect(
    f.operation.cancelRenewal({ subjectId: "buyer", orderId: f.source.id }),
  ).resolves.toEqual({ orderId: f.source.id });
  expect(f.source).toEqual({
    ...sourceBefore,
    status: "requested_cancelation",
  });
  expect(f.next).toEqual({ ...successorBefore, status });
  expect(invoices).toEqual(paidInvoices);
});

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
  ecommerce.storesToBillingModuleWallets = {
    find: async () => [],
    lockWalletAssignments: async () => {},
  };
  f.service.modules.billing.wallet = {
    find: async () => [{ id: "original-wallet" }],
  };
  ecommerce.order.deliverConfirmedWork = jest.fn();
  ecommerce.ordersToProducts.findSelection.mockResolvedValue([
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
    subjectsToEcommerceModuleStores: { lockMemberships: async () => {} },
    subjectsToEcommerceModuleOrders: {
      lockBuyer: async () => {},
      find: jest.fn().mockResolvedValue([{ subjectId: "buyer" }]),
    },
    subjectsToBillingModuleWallets: {
      accessible: async () => [
        { subjectId: "buyer", billingModuleWalletId: "original-wallet" },
      ],
    },
  };
  f.proceed.fulfillPaidOrderInTransaction.mockResolvedValue({ accepted: true });
  return { ...f, nextTerms: next, payment: offer, settlement };
}

it("keeps first-only services out of the automatic debit and reuses the originally paid wallet and currency", async () => {
  const f = walletFixture();
  const renew = () =>
    f.operation.execute({ subjectId: "buyer", orderId: "source" });

  f.settlement.preview.mockResolvedValue({ ...f.payment, id: f.nextTerms.id });
  await expect(renew()).resolves.toEqual({
    orderId: "next",
    requiresConfirmation: true,
  });
  expect(f.settlement.pay).not.toHaveBeenCalled();

  f.settlement.preview.mockResolvedValue(f.nextTerms);
  await expect(renew()).resolves.toEqual({ orderId: "next" });
  expect(f.settlement.pay.mock.calls.map(([input]) => input)).toEqual([
    {
      customerId: "buyer",
      payerWalletId: "original-wallet",
      currencyId: "usd",
      operationKey: "subscription-renewal:next",
      orderId: "next",
      paymentIntentId: "next-intent",
    },
  ]);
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
  f.source.subscriptionPeriodStartsAt = new Date(
    f.source.subscriptionPeriodEndsAt.getTime() - 86_400_000,
  );
  await expect(
    f.operation.execute({ subjectId: "buyer", orderId: "source" }),
  ).resolves.toEqual({ orderId: "next", requiresConfirmation: true });
  expect(f.settlement.pay).not.toHaveBeenCalled();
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

it.each([
  { inheritedContractId: undefined, contractId: "contract" },
  { inheritedContractId: "original-contract", contractId: "original-contract" },
])(
  "prepares one local Stripe payment and reuses it while reconciling provider receipts (contract: $contractId)",
  async ({ inheritedContractId, contractId }) => {
    const f = fixture();
    f.intent.checkoutMetadata.providerContractPaymentIntentId =
      inheritedContractId;
    const props = { subjectId: "buyer", orderId: "source" };
    await expect(f.operation.execute(props)).resolves.toEqual({
      orderId: "next",
    });
    await expect(f.operation.execute(props)).resolves.toEqual({
      orderId: "next",
    });
    expect(f.service.ecommerceOrderCheckout.mock.calls).toEqual([
      [
        expect.objectContaining({
          provider: "stripe",
          ecommerceModule: { orders: [{ id: "next" }] },
        }),
        {
          deferProviderCheckout: true,
          providerContractPaymentIntentId: contractId,
        },
      ],
    ]);
    expect(
      f.service.ecommerceModuleOrderStripePayment.reconcile.mock.calls,
    ).toEqual([[{ id: contractId }], [{ id: contractId }]]);
  },
);

it("defers renewal checkout for another provider that owns subscription scheduling", async () => {
  const f = fixture("custom-scheduled");
  f.service.modules.ecommerce.order.paymentIntent.schedulesSubscriptionPayments.mockImplementation(
    ({ provider }: { provider: string }) => provider === "custom-scheduled",
  );
  await expect(
    f.operation.execute({ subjectId: "buyer", orderId: "source" }),
  ).resolves.toEqual({ orderId: "next" });
  expect(f.next.subscriptionScheduledStartsAt).toEqual(
    f.source.subscriptionScheduledEndsAt,
  );
  expect(f.service.ecommerceOrderCheckout).toHaveBeenCalledWith(
    expect.objectContaining({
      provider: "custom-scheduled",
      ecommerceModule: { orders: [{ id: "next" }] },
    }),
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
  f.service.ecommerceModuleOrderStripePayment.reconcile.mockRejectedValue(
    new Error("Provider receipt reconciliation is already in progress"),
  );
  expect(
    await f.operation.execute(
      { subjectId: "buyer", orderId: "source" },
      { skipProviderReconciliation: true },
    ),
  ).toEqual({ orderId: "next" });
  expect(f.next.subscriptionScheduledStartsAt).toEqual(
    f.source.subscriptionScheduledEndsAt,
  );
});

it("requires buyer confirmation when the recurring price changes and stops the scheduled debit", async () => {
  const f = fixture();
  f.service.modules.ecommerce.storesToProducts.quoteMany.mockResolvedValue([
    { amount: "121", issues: [] },
  ]);
  await expect(
    f.operation.execute({ subjectId: "buyer", orderId: "source" }),
  ).resolves.toEqual({ orderId: "next", requiresConfirmation: true });
  await expect(
    f.service.modules.ecommerce.order.ordersToBillingModulePaymentIntents.findSelection(
      {
        params: {
          filters: {
            and: [{ column: "orderId", method: "eq", value: f.next.id }],
          },
        },
      },
    ),
  ).resolves.toEqual([]);
  expect(
    f.service.modules.ecommerce.order.stopSubscriptionRenewal,
  ).toHaveBeenCalledWith({ id: "source" });
});

it("prepares a manual provider invoice through its ordinary checkout", async () => {
  const f = fixture("yookassa");
  f.service.ecommerceModuleOrderStripePayment.reconcile.mockRejectedValue(
    new Error("Manual provider has no remote subscription contract"),
  );
  await expect(
    f.operation.execute({ subjectId: "buyer", orderId: "source" }),
  ).resolves.toEqual({ orderId: f.next.id });
  expect(f.service.ecommerceOrderCheckout).toHaveBeenCalledWith(
    expect.objectContaining({
      provider: "yookassa",
      ecommerceModule: { orders: [{ id: f.next.id }] },
    }),
    { manualSubscriptionPeriod: true },
  );
  await expect(
    f.service.modules.ecommerce.order.ordersToBillingModulePaymentIntents.findSelection(
      {
        params: {
          filters: {
            and: [{ column: "orderId", method: "eq", value: f.next.id }],
          },
        },
      },
    ),
  ).resolves.toEqual([{ billingModulePaymentIntentId: "next-intent" }]);
});

it("does not prepare a canceled, revoked or not-yet-due subscription", async () => {
  const f = fixture();
  const props = { subjectId: "buyer", orderId: "source" };
  f.source.subscriptionPeriodEndsAt = new Date(
    Date.now() + 25 * 60 * 60 * 1000,
  );
  f.source.subscriptionScheduledEndsAt = f.source.subscriptionPeriodEndsAt;
  await expect(f.operation.execute(props)).resolves.toEqual({});
  f.source.subscriptionPeriodEndsAt = new Date(Date.now() + 60_000);
  f.source.subscriptionScheduledEndsAt = f.source.subscriptionPeriodEndsAt;
  f.source.status = "requested_cancelation";
  await expect(f.operation.execute(props)).resolves.toEqual({});
  f.source.status = "delivering";
  f.source.subscriptionRevokedAt = new Date();
  await expect(f.operation.execute(props)).resolves.toEqual({});
  await expect(
    f.service.modules.ecommerce.order.ordersToBillingModulePaymentIntents.findSelection(
      {
        params: {
          filters: {
            and: [{ column: "orderId", method: "eq", value: f.next.id }],
          },
        },
      },
    ),
  ).resolves.toEqual([]);
});

it("keeps a manual Stripe subscription period payable without inventing a remote contract", async () => {
  const f = fixture();
  f.intent.type = "one_off";
  const props = { subjectId: "buyer", orderId: f.source.id };
  const nextPaymentLinks = {
    params: {
      filters: {
        and: [{ column: "orderId", method: "eq", value: f.next.id }],
      },
    },
  };
  f.service.ecommerceModuleOrderStripePayment.reconcile.mockRejectedValue(
    new Error("Manual Stripe payment has no remote subscription contract"),
  );
  f.service.modules.ecommerce.order.stopSubscriptionRenewal.mockRejectedValue(
    new Error("Manual Stripe payment has no automatic renewal to stop"),
  );
  await expect(f.operation.execute(props)).resolves.toEqual({
    orderId: f.next.id,
  });
  expect(f.service.ecommerceOrderCheckout).toHaveBeenCalledWith(
    expect.objectContaining({
      provider: "stripe",
      ecommerceModule: { orders: [{ id: f.next.id }] },
    }),
    { manualSubscriptionPeriod: true },
  );
  await expect(
    f.service.modules.ecommerce.order.ordersToBillingModulePaymentIntents.findSelection(
      nextPaymentLinks,
    ),
  ).resolves.toEqual([{ billingModulePaymentIntentId: "next-intent" }]);
  f.service.modules.ecommerce.storesToProducts.quoteMany.mockResolvedValue([
    { amount: "121", issues: [] },
  ]);
  f.setLinks([]);
  await expect(f.operation.execute(props)).resolves.toEqual({
    orderId: f.next.id,
    requiresConfirmation: true,
  });
  await expect(
    f.service.modules.ecommerce.order.ordersToBillingModulePaymentIntents.findSelection(
      nextPaymentLinks,
    ),
  ).resolves.toEqual([]);
});

it("keeps the original automatic Stripe contract when preparing the third period", async () => {
  const f = fixture();
  f.intent.id = "second-period-intent";
  f.service.modules.billing.paymentIntentsToInvoices.find.mockResolvedValue([
    { paymentIntentId: f.intent.id, invoiceId: "paid" },
  ]);
  f.intent.checkoutMetadata.providerContractPaymentIntentId =
    "original-contract";
  await expect(
    f.operation.execute({ subjectId: "buyer", orderId: "source" }),
  ).resolves.toEqual({ orderId: f.next.id });
  expect(f.service.ecommerceOrderCheckout).toHaveBeenCalledWith(
    expect.objectContaining({
      id: "buyer",
      provider: "stripe",
      ecommerceModule: { orders: [{ id: f.next.id }] },
    }),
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
    f.service.modules.ecommerce.order.stopSubscriptionRenewal.mock.calls,
  ).toEqual([[{ id: f.source.id }]]);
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
