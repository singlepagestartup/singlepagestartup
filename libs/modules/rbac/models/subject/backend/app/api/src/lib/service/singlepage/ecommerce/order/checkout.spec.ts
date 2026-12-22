/**
 * BDD Suite: checkout for products and subscriptions.
 * Given: a buyer has a cart and may already have a pending payment.
 * When: the buyer confirms terms or retries a payment.
 * Then: checkout rejects stale quotes and keeps accepted terms on retries.
 */
import {
  createTestContext,
  mockEcommerceOrderCheck,
  mockEcommerceOrderUpdate,
  mockBillingModulePaymentIntentCreate,
  mockBillingModulePaymentIntentUpdate,
  mockBillingModulePaymentIntentProvider,
  mockOrdersToBillingModulePaymentIntentsCreate,
  mockBroadcastChannelPushMessage,
} from "./checkout.fixture";
import { validObserverPost } from "@sps/backend-utils";

jest.mock("@sps/broadcast/models/channel/sdk/server", () => ({
  api: {
    pushMessage: (...args: unknown[]) =>
      mockBroadcastChannelPushMessage(...args),
  },
}));

describe("Given: subject starts checkout for a product", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, "log").mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("Then: a one-off product can create a provider checkout", async () => {
    const { service, checkoutOrders } = createTestContext({
      productType: "one_off",
    });
    await expect(
      service.execute({
        id: "subject-1",
        email: "buyer@example.com",
        provider: "stripe",
        ecommerceModule: {
          orders: [{ id: checkoutOrders[0].id, lineIds: ["otp-checkout-1"] }],
        },
      }),
    ).resolves.toEqual({
      billingModule: {
        invoices: [
          {
            id: "invoice-1",
            paymentUrl: "https://pay.test/invoice-1",
          },
        ],
      },
    });
    expect(mockBillingModulePaymentIntentCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ type: "one_off" }),
      }),
    );
    expect(mockBillingModulePaymentIntentProvider).toHaveBeenCalledTimes(1);
    expect(mockBillingModulePaymentIntentProvider).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "payment-intent-1",
        data: expect.objectContaining({ provider: "stripe" }),
      }),
    );
  });

  it("rejects a stale subscription before creating a payment or reserving stock", async () => {
    const { service, checkoutOrders } = createTestContext({
      activeOrderProductId: "another-product",
      quoteVersion: "previous-monthly-quote",
      quotedInterval: "week",
    });
    await expect(
      service.execute({
        id: "subject-1",
        email: "buyer@example.com",
        provider: "stripe",
        ecommerceModule: { orders: [{ id: checkoutOrders[0].id }] },
      }),
    ).rejects.toThrow("Checkout price changed");
    expect(checkoutOrders[0]).toMatchObject({ type: "cart", status: "new" });
    expect(mockBillingModulePaymentIntentCreate).not.toHaveBeenCalled();
    expect(mockBillingModulePaymentIntentProvider).not.toHaveBeenCalled();
    expect(mockOrdersToBillingModulePaymentIntentsCreate).not.toHaveBeenCalled();
  });

  it("uses the confirmed quote interval for both payment and reservation even if earlier metadata differs", async () => {
    const { service, checkoutOrders } = createTestContext({
      activeOrderProductId: "another-product",
      quoteVersion: "v1",
      quotedInterval: "week",
    });
    await service.execute({
      id: "subject-1",
      email: "buyer@example.com",
      provider: "stripe",
      ecommerceModule: { orders: [{ id: checkoutOrders[0].id }] },
    });
    expect(mockBillingModulePaymentIntentCreate).toHaveBeenCalledWith({
      data: { amount: 100, type: "subscription", interval: "week" },
    });
    expect(
      service.modules.ecommerce.order.ordersToBillingModulePaymentIntents
        .reserveCharges,
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        lines: [
          expect.objectContaining({
            snapshot: expect.objectContaining({
              purchaseType: "subscription",
              interval: "week",
              quoteVersion: "v1",
            }),
          }),
        ],
      }),
    );
  });

  it("uses the Billing scheduling capability for another provider's physical subscription", async () => {
    const { service, checkoutOrders } = createTestContext({
      activeOrderProductId: "another-product",
    });
    service.modules.ecommerce.order.paymentIntent.schedulesSubscriptionPayments =
      jest.fn(({ provider }: { provider: string }) => provider === "custom-scheduled");
    (service.modules.ecommerce.product.find as jest.Mock).mockResolvedValue([
      {
        id: "product-target",
        slug: "paid-product",
        type: "subscription",
        kind: "physical",
      },
    ]);
    await expect(
      service.execute({
        id: "subject-1",
        email: "buyer@example.com",
        provider: "custom-scheduled",
        ecommerceModule: { orders: [{ id: checkoutOrders[0].id }] },
      }),
    ).resolves.toEqual({
      billingModule: {
        invoices: [
          { id: "invoice-1", paymentUrl: "https://pay.test/invoice-1" },
        ],
      },
    });
    expect(mockBillingModulePaymentIntentCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ type: "subscription" }),
      }),
    );
    expect(
      service.modules.ecommerce.order.paymentIntent.prepareCheckoutDispatch,
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: "custom-scheduled",
        metadata: expect.objectContaining({ providerRecurringAmount: 100 }),
      }),
    );
    expect(mockBillingModulePaymentIntentProvider).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "payment-intent-1",
        data: expect.objectContaining({ provider: "custom-scheduled" }),
      }),
    );
  });

  it("permits its next period at the trusted provider boundary despite a later legacy local deadline", async () => {
    const now = Date.now();
    jest.spyOn(Date, "now").mockReturnValue(now);
    const context = createTestContext({
      activeOrderProductId: "product-target",
      activeOrderStatus: "delivering",
      quotedInterval: "week",
    });
    Object.assign(context.activeSubscriptionOrder, {
      type: "history",
      subscriptionPeriodInvoiceId: "previous-invoice",
      subscriptionPeriodEndsAt: new Date(now + 24 * 60 * 60 * 1000 + 789),
      subscriptionScheduledEndsAt: new Date(now + 24 * 60 * 60 * 1000),
    });
    Object.assign(context.checkoutOrders[0], {
      subscriptionSourceOrderId: context.activeSubscriptionOrder.id,
      subscriptionSourceInvoiceId: "previous-invoice",
      subscriptionSourceInterval: "month",
    });
    (context.service.modules.ecommerce.order as any).fulfillmentQuoteOptions =
      jest.fn().mockResolvedValue({ fulfilledLineIds: [] });
    await expect(
      context.service.execute({
        id: "subject-1",
        email: "buyer@example.com",
        provider: "stripe",
        ecommerceModule: { orders: [{ id: context.checkoutOrders[0].id }] },
      }),
    ).resolves.toHaveProperty("billingModule.invoices");
    expect(mockBillingModulePaymentIntentCreate).toHaveBeenCalledWith({
      data: { amount: 100, type: "subscription", interval: "month" },
    });
  });

  describe("When: active subscription has the same product", () => {
    it("Then: checkout is rejected with active subscription validation error", async () => {
      const { service, checkoutOrders } = createTestContext({
        activeOrderProductId: "product-target",
      });

      await expect(
        service.execute({
          id: "subject-1",
          email: "subject@example.com",
          provider: "stripe",
          comment: "",
          ecommerceModule: {
            orders: [{ id: checkoutOrders[0].id }],
          },
        }),
      ).rejects.toThrow(
        "Validation error. Checking out order has active subscription products.",
      );

      expect(checkoutOrders[0]).toMatchObject({ type: "cart", status: "new" });
    });

    /**
     * BDD Scenario
     *
     * Given: a Telegram Star checkout attempts to buy a subscription product already active on the subject.
     * When: the checkout service evaluates active subscription products.
     * Then: checkout is rejected with the same validation error and the new checkout order returns to the cart.
     */
    it("Then: telegram-star checkout is rejected with active subscription validation error", async () => {
      const { service, checkoutOrders } = createTestContext({
        activeOrderProductId: "product-target",
      });

      await expect(
        service.execute({
          id: "subject-1",
          account: "telegram-chat-1",
          provider: "telegram-star",
          comment: "",
          ecommerceModule: {
            orders: [{ id: checkoutOrders[0].id }],
          },
        }),
      ).rejects.toThrow(
        "Validation error. Checking out order has active subscription products.",
      );

      expect(checkoutOrders[0]).toMatchObject({ type: "cart", status: "new" });
    });

    /**
     * BDD Scenario
     *
     * Given: an earlier checkout attempt left a subscription order in the new cart status.
     * When: the subject retries checkout for the same subscription product.
     * Then: the stale cart does not count as an active subscription and checkout continues.
     */
    it("Then: a stale new order does not block subscription checkout", async () => {
      const { service, checkoutOrders } = createTestContext({
        activeOrderProductId: "product-target",
        activeOrderStatus: "new",
      });

      await expect(
        service.execute({
          id: "subject-1",
          email: "subject@example.com",
          provider: "stripe",
          comment: "",
          ecommerceModule: {
            orders: [{ id: checkoutOrders[0].id }],
          },
        }),
      ).resolves.toEqual({
        billingModule: {
          invoices: [
            {
              id: "invoice-1",
              paymentUrl: "https://pay.test/invoice-1",
            },
          ],
        },
      });

      expect(checkoutOrders[0]).toMatchObject({
        type: "history",
        status: "paying",
      });
      expect(mockBillingModulePaymentIntentProvider).toHaveBeenCalledTimes(1);
    });
  });

  describe("When: active subscription has another product", () => {
    it("Then: a failed attempt leaves the previous subscription unchanged", async () => {
      const { service, checkoutOrders, activeSubscriptionOrder } =
        createTestContext({
          activeOrderProductId: "product-other",
          paymentIntentCreateError: new Error("stop-after-check"),
        });
      const previousSubscription = { ...activeSubscriptionOrder };
      mockEcommerceOrderUpdate.mockImplementation(async ({ id, data }) => {
        if (id === activeSubscriptionOrder.id) {
          Object.assign(activeSubscriptionOrder, data);
        }
      });

      await expect(
        service.execute({
          id: "subject-1",
          email: "subject@example.com",
          provider: "stripe",
          comment: "",
          ecommerceModule: {
            orders: [{ id: checkoutOrders[0].id }],
          },
        }),
      ).rejects.toThrow("stop-after-check");

      expect(activeSubscriptionOrder).toEqual(previousSubscription);
      expect(checkoutOrders[0]).toMatchObject({ type: "cart", status: "new" });
    });
  });

  describe("When: provider integration fails", () => {
    /**
     * BDD Scenario
     *
     * Given: a validated cart is ready for payment.
     * When: the external payment provider rejects invoice creation.
     * Then: checkout preserves the pending order and payment intent for settlement.
     */
    it("Then: a provider timeout preserves the pending attempt for late settlement", async () => {
      const { service, checkoutOrders } = createTestContext({
        activeOrderProductId: "product-other",
        paymentIntentProviderError: new Error("provider-failure"),
      });
      let pendingIntent: { id: string; status: string } | undefined;
      mockBillingModulePaymentIntentCreate.mockImplementationOnce(
        async ({ data }) => {
          pendingIntent = {
            ...data,
            id: "payment-intent-1",
            status: "requires_payment_method",
          };
          return pendingIntent;
        },
      );
      mockBillingModulePaymentIntentUpdate.mockImplementation(async ({ data }) =>
        Object.assign(pendingIntent!, data),
      );
      mockBillingModulePaymentIntentProvider.mockImplementationOnce(
        async ({ id }) => {
          expect(checkoutOrders[0]).toMatchObject({
            type: "history",
            status: "paying",
          });
          expect(pendingIntent).toMatchObject({
            id,
            status: "requires_payment_method",
          });
          expect(mockOrdersToBillingModulePaymentIntentsCreate).toHaveBeenCalledWith({
            data: {
              orderId: checkoutOrders[0].id,
              billingModulePaymentIntentId: id,
            },
          });
          throw new Error("provider-failure");
        },
      );

      await expect(
        service.execute({
          id: "subject-1",
          email: "subject@example.com",
          provider: "stripe",
          comment: "",
          ecommerceModule: {
            orders: [{ id: checkoutOrders[0].id }],
          },
        }),
      ).rejects.toThrow("provider-failure");

      expect(checkoutOrders[0]).toMatchObject({
        type: "history",
        status: "paying",
      });
      expect(pendingIntent?.status).toBe("requires_payment_method");
    });
  });

  describe("When: multiple checkout orders share currency and attributes", () => {
    it("Then: both orders share one invoice for their combined amount", async () => {
      const { service, checkoutOrders } = createTestContext({
        activeOrderProductId: "product-other",
        checkoutOrderIds: ["order-checkout-1", "order-checkout-2"],
        productType: "one_off",
      });
      const paymentIntents = new Map<string, { id: string; amount: number }>();
      const issuedInvoices: {
        paymentIntentId: string;
        invoice: { id: string; amount: number };
      }[] = [];
      mockBillingModulePaymentIntentCreate.mockImplementation(
        async ({ data }) => {
          const intent = {
            ...data,
            id: `payment-intent-${paymentIntents.size + 1}`,
          };
          paymentIntents.set(intent.id, intent);
          return intent;
        },
      );
      mockBillingModulePaymentIntentUpdate.mockImplementation(
        async ({ id, data }) => Object.assign(paymentIntents.get(id)!, data),
      );
      mockBillingModulePaymentIntentProvider.mockImplementation(
        async ({ id }) => {
          issuedInvoices.push({
            paymentIntentId: id,
            invoice: {
              id: `invoice-${issuedInvoices.length + 1}`,
              amount: paymentIntents.get(id)!.amount,
            },
          });
          return {};
        },
      );
      (
        service.modules.billing.paymentIntentsToInvoices.find as jest.Mock
      ).mockImplementation(async () =>
        issuedInvoices.map(({ paymentIntentId, invoice }) => ({
          paymentIntentId,
          invoiceId: invoice.id,
        })),
      );
      (service.modules.billing.invoice.find as jest.Mock).mockImplementation(async () =>
        issuedInvoices.map(({ invoice }) => invoice),
      );

      const result = await service.execute({
        id: "subject-1",
        email: "subject@example.com",
        provider: "stripe",
        comment: "",
        ecommerceModule: {
          orders: checkoutOrders.map((checkoutOrder) => ({
            id: checkoutOrder.id,
          })),
        },
      });

      expect(result.billingModule.invoices).toEqual([
        { id: "invoice-1", amount: 200 },
      ]);
      const orderLinks =
        mockOrdersToBillingModulePaymentIntentsCreate.mock.calls.map(
          ([{ data }]) => data,
        );
      expect(orderLinks).toHaveLength(2);
      expect(orderLinks).toEqual(
        expect.arrayContaining(
          checkoutOrders.map(({ id }) => ({
            orderId: id,
            billingModulePaymentIntentId: issuedInvoices[0].paymentIntentId,
          })),
        ),
      );
    });
  });

  it("keeps different currencies in separate payments while combining matching orders", async () => {
    const { service, checkoutOrders } = createTestContext({
      activeOrderProductId: "product-other",
      productType: "one_off",
      checkoutOrderIds: ["usd-1", "rub-1", "usd-2"],
      currencyByOrderId: { "usd-1": "usd", "rub-1": "rub", "usd-2": "usd" },
    });
    const paymentIntents = new Map<string, { id: string; amount: number }>();
    const issuedInvoices: {
      paymentIntentId: string;
      invoice: { id: string; amount: number; paymentUrl: string };
    }[] = [];
    mockBillingModulePaymentIntentCreate.mockImplementation(async ({ data }) => {
      const intent = { ...data, id: `payment-${paymentIntents.size + 1}` };
      paymentIntents.set(intent.id, intent);
      return intent;
    });
    mockBillingModulePaymentIntentUpdate.mockImplementation(
      async ({ id, data }) => Object.assign(paymentIntents.get(id)!, data),
    );
    mockBillingModulePaymentIntentProvider.mockImplementation(
      async ({ id, data }) => {
        issuedInvoices.push({
          paymentIntentId: id,
          invoice: {
            id: `invoice-${data.currencyId}`,
            amount: paymentIntents.get(id)!.amount,
            paymentUrl: `https://pay.test/${data.provider}/${data.currencyId}`,
          },
        });
        return {};
      },
    );
    (
      service.modules.billing.paymentIntentsToInvoices.find as jest.Mock
    ).mockImplementation(async () =>
      issuedInvoices.map(({ paymentIntentId, invoice }) => ({
        paymentIntentId,
        invoiceId: invoice.id,
      })),
    );
    (service.modules.billing.invoice.find as jest.Mock).mockImplementation(
      async () => issuedInvoices.map(({ invoice }) => invoice),
    );

    const result = await service.execute({
      id: "subject-1",
      email: "subject@example.com",
      provider: "stripe",
      comment: "",
      ecommerceModule: { orders: checkoutOrders.map(({ id }) => ({ id })) },
    });

    expect(result.billingModule.invoices).toHaveLength(2);
    expect(result.billingModule.invoices).toEqual(
      expect.arrayContaining([
        { id: "invoice-usd", amount: 200, paymentUrl: "https://pay.test/stripe/usd" },
        { id: "invoice-rub", amount: 100, paymentUrl: "https://pay.test/stripe/rub" },
      ]),
    );
    const orderInvoiceLinks =
      mockOrdersToBillingModulePaymentIntentsCreate.mock.calls.map(([{ data }]) => ({
        orderId: data.orderId,
        invoiceId: issuedInvoices.find(
          ({ paymentIntentId }) => paymentIntentId === data.billingModulePaymentIntentId,
        )?.invoice.id,
      }));
    expect(orderInvoiceLinks).toHaveLength(3);
    expect(orderInvoiceLinks).toEqual(
      expect.arrayContaining([
        { orderId: "usd-1", invoiceId: "invoice-usd" },
        { orderId: "usd-2", invoiceId: "invoice-usd" },
        { orderId: "rub-1", invoiceId: "invoice-rub" },
      ]),
    );
  });

  describe("When: checkout payload contains a deleted order id", () => {
    /**
     * BDD Scenario
     *
     * Given: one requested order still exists and another was already deleted.
     * When: checkout resolves the requested orders.
     * Then: only the existing order participates in checkout.
     */
    it("Then: stale order ids are excluded from downstream processing", async () => {
      const { service, checkoutOrders } = createTestContext({
        activeOrderProductId: "product-other",
      });
      const paymentIntent = { id: "payment-intent-1", amount: 0 };
      mockBillingModulePaymentIntentCreate.mockImplementation(
        async ({ data }) => Object.assign(paymentIntent, data),
      );
      mockBillingModulePaymentIntentUpdate.mockImplementation(
        async ({ data }) => Object.assign(paymentIntent, data),
      );
      mockBillingModulePaymentIntentProvider.mockImplementation(async () => {
        (service.modules.billing.invoice.find as jest.Mock).mockResolvedValue([
          { id: "invoice-1", amount: paymentIntent.amount },
        ]);
        return {};
      });

      const result = await service.execute({
        id: "subject-1",
        email: "subject@example.com",
        provider: "stripe",
        comment: "",
        ecommerceModule: {
          orders: [{ id: checkoutOrders[0].id }, { id: "deleted-order" }],
        },
      });

      expect(result.billingModule.invoices).toEqual([
        { id: "invoice-1", amount: 100 },
      ]);
      expect(
        mockOrdersToBillingModulePaymentIntentsCreate.mock.calls.map(
          ([{ data }]) => data,
        ),
      ).toEqual([
        {
          orderId: checkoutOrders[0].id,
          billingModulePaymentIntentId: paymentIntent.id,
        },
      ]);
    });
  });

  describe("When: checkout completes successfully", () => {
    it("checks a settled free order after registering its subject observer", async () => {
      const { service, checkoutOrders } = createTestContext({
        activeOrderProductId: "product-other",
      });
      mockBillingModulePaymentIntentCreate.mockResolvedValueOnce({
        id: "free-intent",
        amount: 0,
      });
      const id = checkoutOrders[0].id;
      const orderUrl = `http://localhost:4000/api/ecommerce/orders/${id}`;
      const subjectCheckUrl = "http://localhost:4000/api/rbac/subjects/subject-1/check";
      let registrationsAtCheck: typeof mockBroadcastChannelPushMessage.mock.calls = [];
      mockEcommerceOrderCheck.mockImplementationOnce(async () => {
        registrationsAtCheck = [...mockBroadcastChannelPushMessage.mock.calls];
      });

      await service.execute({
        id: "subject-1",
        email: "subject@example.com",
        provider: "paykeeper",
        ecommerceModule: { orders: [{ id }] },
      });
      expect(mockEcommerceOrderCheck).toHaveBeenCalledWith(
        expect.objectContaining({ id }),
      );

      const registrations = registrationsAtCheck.map(([{ data }]) => ({
        data,
        payload: JSON.parse(data.payload),
      }));
      for (const trigger of [
        { method: "PATCH", url: orderUrl },
        { method: "POST", url: `${orderUrl}/check` },
      ]) {
        const registration = registrations.find(({ payload }) =>
          payload.trigger.method === trigger.method &&
          payload.trigger.url === trigger.url,
        );
        expect(registration?.data).toMatchObject({ deduplicate: true });
        expect(registration!.data.payload).not.toContain("test-rbac-secret");
        const subjectPost = registration!.payload.pipe.find(
          (step: { url: string }) => step.url === subjectCheckUrl,
        );
        expect(subjectPost).toMatchObject({
          method: "POST",
          postSignature: expect.any(String),
        });
        expect(validObserverPost(subjectPost.url, subjectPost.postSignature)).toBe(true);
      }
    });

    it("Then: observer messages are scheduled for webhook check and RBAC subject recheck", async () => {
      const { service, checkoutOrders } = createTestContext({
        activeOrderProductId: "product-other",
      });

      await service.execute({
        id: "subject-1",
        email: "subject@example.com",
        provider: "stripe",
        comment: "",
        ecommerceModule: {
          orders: [{ id: checkoutOrders[0].id }],
        },
      });

      const orderUrl = `http://localhost:4000/api/ecommerce/orders/${checkoutOrders[0].id}`;
      const subjectCheckUrl = "http://localhost:4000/api/rbac/subjects/subject-1/check";
      const registrations = mockBroadcastChannelPushMessage.mock.calls.map(
        ([{ data }]) => {
          expect(data).toMatchObject({ slug: "observer", deduplicate: true });
          expect(data.payload).not.toContain("test-rbac-secret");
          const { trigger, pipe } = JSON.parse(data.payload);
          for (const step of pipe) {
            expect(step).not.toHaveProperty("headers");
            expect(step).not.toHaveProperty("body");
            expect(step).toMatchObject({
              type: "request",
              method: "POST",
              postSignature: expect.any(String),
            });
            expect(validObserverPost(step.url, step.postSignature)).toBe(true);
            expect(validObserverPost(step.url, "")).toBe(false);
          }
          return {
            trigger,
            urls: pipe.map((step: { url: string }) => step.url),
          };
        },
      );

      expect(registrations).toEqual(
        expect.arrayContaining([
          {
            trigger: {
              type: "request",
              method: "POST",
              url: "http://localhost:4000/api/rbac/subjects/ecommerce-module/orders/payment-intents/stripe/webhook",
            },
            urls: [`${orderUrl}/check`, subjectCheckUrl],
          },
          {
            trigger: { type: "request", method: "PATCH", url: orderUrl },
            urls: [subjectCheckUrl],
          },
          {
            trigger: { type: "request", method: "POST", url: `${orderUrl}/check` },
            urls: [subjectCheckUrl],
          },
        ]),
      );
      expect(checkoutOrders[0].status).toBe("paying");
    });
  });
});

describe("Retrying a pending subscription", () => {
  beforeEach(() => jest.clearAllMocks());
  it("allows the same product when the original paying history has no settlement", async () => {
    const { service, checkoutOrders, activeSubscriptionOrder } =
      createTestContext({
        activeOrderProductId: "product-target",
        activeOrderStatus: "paying",
      });
    mockEcommerceOrderUpdate.mockImplementation(async ({ id, data }) => {
      if (id === activeSubscriptionOrder.id) {
        Object.assign(activeSubscriptionOrder, data);
      }
    });
    await expect(
      service.execute({
        id: "subject-1",
        provider: "stripe",
        email: "owner@example.test",
        ecommerceModule: { orders: [{ id: checkoutOrders[0].id }] },
      }),
    ).resolves.toEqual({
      billingModule: {
        invoices: [
          { id: "invoice-1", paymentUrl: "https://pay.test/invoice-1" },
        ],
      },
    });
    expect(checkoutOrders[0]).toMatchObject({ type: "history", status: "paying" });
    expect(activeSubscriptionOrder.status).toBe("paying");
    expect(mockBillingModulePaymentIntentProvider).toHaveBeenCalledTimes(1);
  });
  it("still blocks the same product when a paying history has settled", async () => {
    const { service, checkoutOrders } = createTestContext({
      activeOrderProductId: "product-target",
      activeOrderStatus: "paying",
      activeOrderSettled: true,
    });
    await expect(
      service.execute({
        id: "subject-1",
        provider: "stripe",
        email: "owner@example.test",
        ecommerceModule: { orders: [{ id: checkoutOrders[0].id }] },
      }),
    ).rejects.toThrow("active subscription products");
    expect(mockBillingModulePaymentIntentProvider).not.toHaveBeenCalled();
    expect(checkoutOrders[0]).toMatchObject({ type: "cart", status: "new" });
  });
  it("does not overwrite a successful late settlement while compensating a provider timeout", async () => {
    const { service, checkoutOrders } = createTestContext({
      productType: "one_off",
      paymentIntentProviderError: new Error("timeout"),
    });
    const paymentIntent = {
      id: "payment-intent-1",
      status: "requires_payment_method",
    };
    mockBillingModulePaymentIntentCreate.mockImplementationOnce(async ({ data }) =>
      Object.assign(paymentIntent, data),
    );
    mockBillingModulePaymentIntentUpdate.mockImplementation(async ({ data }) =>
      Object.assign(paymentIntent, data),
    );
    (
      service.modules.ecommerce.order.paymentIntent.findById as jest.Mock
    ).mockResolvedValue(paymentIntent);
    mockBillingModulePaymentIntentProvider.mockImplementationOnce(async () => {
      Object.assign(checkoutOrders[0], { type: "history", status: "paid" });
      paymentIntent.status = "succeeded";
      throw new Error("timeout");
    });
    await expect(
      service.execute({
        id: "subject-1",
        provider: "stripe",
        email: "owner@example.test",
        ecommerceModule: { orders: [{ id: checkoutOrders[0].id }] },
      }),
    ).rejects.toThrow("timeout");
    expect(checkoutOrders[0]).toMatchObject({ type: "history", status: "paid" });
    expect(paymentIntent.status).toBe("succeeded");
  });
});

it("rolls back the claimed cart when local payment preparation fails", async () => {
  jest.clearAllMocks();
  const { service, checkoutOrders } = createTestContext({
    productType: "one_off",
  });
  mockBillingModulePaymentIntentCreate.mockRejectedValueOnce(
    new Error("create-failed"),
  );
  const checkout = {
    id: "subject-1",
    provider: "stripe" as const,
    email: "owner@example.test",
    ecommerceModule: { orders: checkoutOrders.map(({ id }) => ({ id })) },
  };
  await expect(service.execute(checkout)).rejects.toThrow("create-failed");
  expect(checkoutOrders[0]).toMatchObject({ type: "cart", status: "new" });
  expect(mockBillingModulePaymentIntentProvider).not.toHaveBeenCalled();
  expect(mockBroadcastChannelPushMessage).not.toHaveBeenCalled();

  await expect(service.execute(checkout)).resolves.toEqual({
    billingModule: {
      invoices: [{ id: "invoice-1", paymentUrl: "https://pay.test/invoice-1" }],
    },
  });
  expect(checkoutOrders[0]).toMatchObject({ type: "history", status: "paying" });
  expect(mockBillingModulePaymentIntentProvider).toHaveBeenCalledTimes(1);
});

it("requires saving a newly defaulted service before any checkout writes", async () => {
  jest.clearAllMocks();
  const { service, checkoutOrders } = createTestContext({
    productType: "one_off",
  });
  const quoteMany = service.modules.ecommerce.storesToProducts
    .quoteMany as jest.Mock;
  const originalQuote = quoteMany.getMockImplementation()!;
  quoteMany.mockImplementation(async (inputs) => {
    const quotes = await originalQuote(inputs);
    return quotes.map((quote: any) => ({
      ...quote,
      charges: [
        ...quote.charges,
        {
          ...quote.charges[0],
          offerId: "default-contractor-delivery",
          productId: "delivery-product",
          role: "delivery",
          quantity: 1,
        },
      ],
    }));
  });
  await expect(
    service.execute({
      id: "subject-1",
      provider: "stripe",
      email: "buyer@example.test",
      ecommerceModule: { orders: [{ id: checkoutOrders[0].id }] },
    }),
  ).rejects.toThrow("Save the current cart service selection");
  expect(service.modules.ecommerce.order.update).not.toHaveBeenCalled();
  expect(mockBillingModulePaymentIntentCreate).not.toHaveBeenCalled();
  expect(mockBillingModulePaymentIntentProvider).not.toHaveBeenCalled();
  expect(
    service.modules.ecommerce.order.ordersToBillingModulePaymentIntents
      .reserveCharges,
  ).not.toHaveBeenCalled();
});

it.each([false, true])(
  "reserves the configured order using its quoted destination and contractor, pickup=%s",
  async (pickup) => {
    jest.clearAllMocks();
    const { service, checkoutOrders } = createTestContext({
      productType: "one_off",
    });
    const orderId = checkoutOrders[0].id;
    const destination = {
      address: "City Street 10",
      region: "Area",
      ...(pickup ? { pickupPointId: "point-at-another-shop" } : {}),
    };
    const normalizedDestination = pickup ? {} : destination;
    const lines = [
      {
        id: "primary",
        orderId,
        productId: "product-target",
        offerId: "offer-target",
        quantity: 2,
        parentLineId: null,
        destination: { ...destination },
        quoteVersion: "configured-v1",
      },
      {
        id: "delivery",
        orderId,
        productId: "delivery-product",
        offerId: "delivery-offer",
        quantity: 1,
        parentLineId: "primary",
      },
      {
        id: "assembly",
        orderId,
        productId: "assembly-product",
        offerId: "assembly-offer",
        quantity: 1,
        parentLineId: "primary",
      },
    ];
    const originalLines = (
      service.modules.ecommerce.ordersToProducts.findSelection as jest.Mock
    ).getMockImplementation()!;
    (
      service.modules.ecommerce.ordersToProducts.findSelection as jest.Mock
    ).mockImplementation((props) => {
      const filters = props?.params?.filters?.and ?? [];
      if (
        filters.some(
          (filter: any) =>
            filter.column === "orderId" &&
            (filter.value === orderId ||
              (Array.isArray(filter.value) && filter.value.includes(orderId))),
        )
      ) {
        return Promise.resolve(lines);
      }
      return originalLines(props);
    });
    (service.modules.ecommerce.product.find as jest.Mock).mockResolvedValue([
      {
        id: "product-target",
        slug: "paid-product",
        type: "one_off",
        kind: "physical",
        title: { en: "Configured product" },
      },
      {
        id: "delivery-product",
        type: "one_off",
        kind: "service",
        title: { en: "Delivery" },
      },
      {
        id: "assembly-product",
        type: "one_off",
        kind: "service",
        title: { en: "Assembly" },
      },
    ]);
    const originalQuotes = (
      service.modules.ecommerce.storesToProducts.quoteMany as jest.Mock
    ).getMockImplementation()!;
    (
      service.modules.ecommerce.storesToProducts.quoteMany as jest.Mock
    ).mockImplementation(async (inputs) => {
      const [quote] = await originalQuotes(inputs);
      const charge = quote.charges[0];
      return [
        {
          ...quote,
          destination: { ...normalizedDestination },
          amount: "130.00",
          version: "configured-v1",
          charges: [
            { ...charge, amount: "100.00" },
            {
              ...charge,
              lineId: "delivery",
              productId: "delivery-product",
              offerId: "delivery-offer",
              storeId: "contractor-store",
              providerStoreId: "contractor-store",
              role: "delivery",
              quantity: 1,
              amount: "20.00",
            },
            {
              ...charge,
              lineId: "assembly",
              productId: "assembly-product",
              offerId: "assembly-offer",
              role: "add-on",
              recurrence: "first",
              quantity: 1,
              amount: "10.00",
            },
          ],
        },
      ];
    });
    await expect(
      service.execute({
        id: "subject-1",
        provider: "stripe",
        email: "buyer@example.test",
        ecommerceModule: { orders: [{ id: orderId }] },
      }),
    ).resolves.toEqual({
      billingModule: {
        invoices: [{ id: "invoice-1", paymentUrl: "https://pay.test/invoice-1" }],
      },
    });
    expect(checkoutOrders[0]).toMatchObject({ type: "history", status: "paying" });
    expect(
      service.modules.ecommerce.storesToProducts.quoteMany,
    ).toHaveBeenCalledWith([
      {
        offerId: "offer-target",
        quantity: 2,
        currencyId: "currency-1",
        lineId: "primary",
        destination,
        services: [
          { offerId: "delivery-offer", quantity: 1, lineId: "delivery" },
          { offerId: "assembly-offer", quantity: 1, lineId: "assembly" },
        ],
      },
    ]);
    const reserve = service.modules.ecommerce.order
      .ordersToBillingModulePaymentIntents.reserveCharges as jest.Mock;
    expect(reserve).toHaveBeenCalledTimes(1);
    const reservedLines = reserve.mock.calls[0][0].lines;
    expect(reservedLines).toHaveLength(3);
    expect(reservedLines.find((line: any) => line.orderLineId === "primary")).toMatchObject({
      orderId,
      offerId: "offer-target",
      quantity: 2,
      snapshot: { charge: { storeId: "store-1" } },
    });
    expect(reservedLines.find((line: any) => line.orderLineId === "delivery")).toMatchObject({
      orderId,
      offerId: "delivery-offer",
      quantity: 1,
      snapshot: {
        charge: {
          offerId: "delivery-offer",
          storeId: "contractor-store",
          providerStoreId: "contractor-store",
        },
      },
    });
    expect(reservedLines.find((line: any) => line.orderLineId === "assembly")).toMatchObject({
      orderId,
      offerId: "assembly-offer",
      quantity: 1,
      snapshot: {
        parentLineId: "primary",
        charge: { recurrence: "first", role: "add-on", amount: "10.00" },
      },
    });
    for (const line of reservedLines) {
      expect(line.snapshot).toMatchObject({
        currencyId: "currency-1",
        orderAmount: "130.00",
        quoteVersion: "configured-v1",
      });
      expect(line.snapshot.destination).toEqual(normalizedDestination);
    }
    expect(lines[0].destination).toEqual(destination);
    expect(service.modules.ecommerce.order.find).toHaveBeenCalledWith({
      params: {
        filters: {
          and: [{ column: "id", method: "inArray", value: [orderId] }],
        },
      },
    });
    expect(
      (service.modules.ecommerce.order.update as jest.Mock).mock.calls.every(
        ([props]) => props.id === orderId,
      ),
    ).toBe(true);
  },
);

it("keeps the unsent currencies prepared after a multi-currency provider failure", async () => {
  jest.clearAllMocks();
  const { service, checkoutOrders } = createTestContext({
    productType: "one_off",
    checkoutOrderIds: ["first", "second", "third"],
    currencyByOrderId: { first: "usd", second: "eur", third: "rub" },
  });
  const intents = new Map(
    ["first", "second", "third"].map((id) => [
      `intent-${id}`,
      { id: `intent-${id}`, amount: 100, status: "requires_payment_method" },
    ]),
  );
  let links: {
    id: string;
    orderId: string;
    billingModulePaymentIntentId: string;
  }[] = [];
  (
    service.modules.billing.paymentIntentsToInvoices.find as jest.Mock
  ).mockResolvedValue([]);
  (
    service.modules.ecommerce.order.paymentIntent.findById as jest.Mock
  ).mockImplementation(async ({ id }) => intents.get(id));
  mockBillingModulePaymentIntentUpdate.mockImplementation(async ({ id, data }) =>
    Object.assign(intents.get(id)!, data),
  );
  (
    service.modules.ecommerce.order.paymentIntent.prepareCheckoutDispatch as jest.Mock
  ).mockImplementation(async (dispatch) => {
    Object.assign(intents.get(dispatch.id)!, { dispatch });
  });
  (
    service.modules.ecommerce.order.ordersToBillingModulePaymentIntents
      .findSelection as jest.Mock
  ).mockImplementation(async (query) => {
    const intentIds = query.params.filters.and.find(
      (filter) => filter.column === "billingModulePaymentIntentId",
    )?.value;
    return links.filter(
      (link) =>
        !intentIds || intentIds.includes(link.billingModulePaymentIntentId),
    );
  });
  const deleteLink = jest.fn().mockImplementation(async ({ id }) => {
    const deleted = links.find((link) => link.id === id);
    links = links.filter((link) => link.id !== id);
    return deleted;
  });
  service.modules.ecommerce.order.ordersToBillingModulePaymentIntents.delete =
    deleteLink;
  for (const intent of intents.values()) {
    mockBillingModulePaymentIntentCreate.mockResolvedValueOnce(intent);
  }
  mockOrdersToBillingModulePaymentIntentsCreate.mockImplementation(
    async ({ data }) => {
      const link = { id: `link-${data.orderId}`, ...data };
      links.push(link);
      return link;
    },
  );
  mockBillingModulePaymentIntentProvider
    .mockResolvedValueOnce({})
    .mockRejectedValueOnce(new Error("second-timeout"));
  await expect(
    service.execute({
      id: "subject-1",
      provider: "stripe",
      email: "owner@example.test",
      ecommerceModule: { orders: checkoutOrders.map(({ id }) => ({ id })) },
    }),
  ).rejects.toThrow("second-timeout");
  expect(checkoutOrders[0]).toMatchObject({
    type: "history",
    status: "paying",
  });
  expect(checkoutOrders[1]).toMatchObject({
    type: "history",
    status: "paying",
  });
  expect(checkoutOrders[2]).toMatchObject({
    type: "history",
    status: "paying",
  });
  expect([...intents.values()].map((intent) => intent.status)).toEqual([
    "requires_payment_method",
    "requires_payment_method",
    "requires_payment_method",
  ]);
  expect(
    links.map(({ orderId, billingModulePaymentIntentId }) => [
      orderId,
      billingModulePaymentIntentId,
    ]).sort(),
  ).toEqual([
    ["first", "intent-first"],
    ["second", "intent-second"],
    ["third", "intent-third"],
  ]);
  expect(intents.get("intent-third")).toMatchObject({
    dispatch: {
      provider: "stripe",
      currencyId: "rub",
      metadata: { ecommerceModule: { orders: [{ id: "third" }] } },
    },
  });
  expect(
    mockBillingModulePaymentIntentProvider.mock.calls.map(([{ id, data }]) => ({
      id,
      currencyId: data.currencyId,
    })),
  ).toEqual([
    { id: "intent-first", currencyId: "usd" },
    { id: "intent-second", currencyId: "eur" },
  ]);
});

it("validates every requested order before claiming any cart", async () => {
  jest.clearAllMocks();
  const { service, checkoutOrders } = createTestContext({
    productType: "one_off",
    checkoutOrderIds: ["first", "empty"],
  });
  const initialOrders = structuredClone(checkoutOrders);
  (
    service.modules.ecommerce.ordersToProducts.findSelection as jest.Mock
  ).mockResolvedValue([
    {
      id: "line-first",
      orderId: "first",
      productId: "product-target",
      quantity: 1,
      offerId: "offer-target",
      parentLineId: null,
      destination: {},
    },
  ]);
  await expect(
    service.execute({
      id: "subject-1",
      provider: "stripe",
      email: "owner@example.test",
      ecommerceModule: { orders: checkoutOrders.map(({ id }) => ({ id })) },
    }),
  ).rejects.toThrow("Every checkout order must have products");
  expect(mockEcommerceOrderUpdate).not.toHaveBeenCalled();
  expect(mockBillingModulePaymentIntentCreate).not.toHaveBeenCalled();
  expect(checkoutOrders).toEqual(initialOrders);
});

it.each([[2], [1, 1]])(
  "rejects an invalid legacy single-unit order before preparing payment",
  async (...quantities) => {
    jest.clearAllMocks();
    const { service, checkoutOrders } = createTestContext({
      productType: "one_off",
    });
    const initialOrders = structuredClone(checkoutOrders);
    const [{ id: orderId }] = checkoutOrders;
    (service.modules.ecommerce.product.find as jest.Mock).mockResolvedValue([
      { id: "product-target", type: "one_off", singleUnitPerOrder: true },
    ]);
    (
      service.modules.ecommerce.ordersToProducts.findSelection as jest.Mock
    ).mockResolvedValue(
      quantities.map((quantity, index) => ({
        id: `legacy-line-${index}`,
        orderId,
        productId: "product-target",
        offerId: null,
        quantity,
      })),
    );
    await expect(
      service.execute({
        id: "subject-1",
        provider: "stripe",
        email: "owner@example.test",
        ecommerceModule: { orders: [{ id: orderId }] },
      }),
    ).rejects.toThrow("one unit at a time");
    expect(mockEcommerceOrderUpdate).not.toHaveBeenCalled();
    expect(mockBillingModulePaymentIntentCreate).not.toHaveBeenCalled();
    expect(mockBillingModulePaymentIntentProvider).not.toHaveBeenCalled();
    expect(checkoutOrders).toEqual(initialOrders);
  },
);

it.each([["first"], ["first", "child"], ["first", "foreign"]])(
  "rejects an incomplete or stale primary line selection %j before claiming the order",
  async (...lineIds) => {
    jest.clearAllMocks();
    const { service, checkoutOrders } = createTestContext({
      productType: "one_off",
    });
    const initialOrders = structuredClone(checkoutOrders);
    const [{ id: orderId }] = checkoutOrders;
    (
      service.modules.ecommerce.ordersToProducts.findSelection as jest.Mock
    ).mockResolvedValue([
      { id: "first", orderId, parentLineId: null },
      { id: "second", orderId, parentLineId: null },
      { id: "child", orderId, parentLineId: "first" },
    ]);
    await expect(
      service.execute({
        id: "subject-1",
        provider: "stripe",
        email: "owner@example.test",
        ecommerceModule: { orders: [{ id: orderId, lineIds }] },
      }),
    ).rejects.toThrow("The selected cart items changed");
    expect(checkoutOrders).toEqual(initialOrders);
    expect(mockEcommerceOrderUpdate).not.toHaveBeenCalled();
    expect(mockBillingModulePaymentIntentCreate).not.toHaveBeenCalled();
  },
);

it("creates a separate recurring intent for each subscription order", async () => {
  jest.clearAllMocks();
  const { service, checkoutOrders, transactionActive } = createTestContext({
    activeOrderProductId: "product-other",
    checkoutOrderIds: ["first", "second"],
    productType: "subscription",
  });
  const paymentIntents = new Map<string, { id: string; amount: number }>();
  const issuedInvoices: {
    paymentIntentId: string;
    invoice: { id: string; amount: number };
    orderIds: string[];
  }[] = [];
  mockBillingModulePaymentIntentCreate.mockImplementation(async ({ data }) => {
    const intent = { ...data, id: `intent-${paymentIntents.size + 1}` };
    paymentIntents.set(intent.id, intent);
    return intent;
  });
  mockBillingModulePaymentIntentUpdate.mockImplementation(
    async ({ id, data }) => Object.assign(paymentIntents.get(id)!, data),
  );
  mockBillingModulePaymentIntentProvider.mockImplementation(
    async ({ id, data }) => {
      expect(transactionActive()).toBe(false);
      issuedInvoices.push({
        paymentIntentId: id,
        invoice: { id: `invoice-${id}`, amount: paymentIntents.get(id)!.amount },
        orderIds: data.metadata.ecommerceModule.orders.map(
          (order: { id: string }) => order.id,
        ),
      });
      return {};
    },
  );
  (service.modules.billing.paymentIntentsToInvoices.find as jest.Mock)
    .mockImplementation(async () =>
      issuedInvoices.map(({ paymentIntentId, invoice }) => ({
        paymentIntentId,
        invoiceId: invoice.id,
      })),
    );
  (service.modules.billing.invoice.find as jest.Mock).mockImplementation(
    async () => issuedInvoices.map(({ invoice }) => invoice),
  );

  const result = await service.execute({
    id: "subject-1",
    provider: "stripe",
    email: "owner@example.test",
    ecommerceModule: { orders: checkoutOrders.map(({ id }) => ({ id })) },
  });
  expect(result.billingModule.invoices).toHaveLength(2);
  expect(result.billingModule.invoices).toEqual(
    expect.arrayContaining([
      { id: "invoice-intent-1", amount: 100 },
      { id: "invoice-intent-2", amount: 100 },
    ]),
  );
  const orderInvoiceLinks =
    mockOrdersToBillingModulePaymentIntentsCreate.mock.calls.map(([{ data }]) => {
      const issuedInvoice = issuedInvoices.find(
        ({ paymentIntentId }) => paymentIntentId === data.billingModulePaymentIntentId,
      );
      return {
        orderId: data.orderId,
        invoiceId: issuedInvoice?.invoice.id,
        providerOrderIds: issuedInvoice?.orderIds,
      };
    });
  expect(orderInvoiceLinks).toHaveLength(2);
  expect(orderInvoiceLinks).toEqual(
    expect.arrayContaining([
      { orderId: "first", invoiceId: expect.any(String), providerOrderIds: ["first"] },
      { orderId: "second", invoiceId: expect.any(String), providerOrderIds: ["second"] },
    ]),
  );
});

it("registers timeout recovery after commit and before calling the provider", async () => {
  jest.clearAllMocks();
  const { service, checkoutOrders, transactionActive } = createTestContext({
    productType: "one_off",
  });
  const orderUrl = `http://localhost:4000/api/ecommerce/orders/${checkoutOrders[0].id}`;
  const subjectCheckUrl = "http://localhost:4000/api/rbac/subjects/subject-1/check";
  const registeredObservers: unknown[] = [];
  mockBroadcastChannelPushMessage.mockImplementation(async ({ data }) => {
    expect(transactionActive()).toBe(false);
    expect(checkoutOrders[0]).toMatchObject({ type: "history", status: "paying" });
    const { trigger, pipe } = JSON.parse(data.payload);
    registeredObservers.push({
      trigger,
      urls: pipe.map((step: { url: string }) => step.url),
    });
    return { ok: true };
  });
  mockBillingModulePaymentIntentProvider.mockImplementationOnce(async () => {
    expect(registeredObservers).toHaveLength(3);
    expect(registeredObservers).toEqual(
      expect.arrayContaining([
        {
          trigger: {
            type: "request",
            method: "POST",
            url: "http://localhost:4000/api/rbac/subjects/ecommerce-module/orders/payment-intents/stripe/webhook",
          },
          urls: [`${orderUrl}/check`, subjectCheckUrl],
        },
        {
          trigger: { type: "request", method: "PATCH", url: orderUrl },
          urls: [subjectCheckUrl],
        },
        {
          trigger: { type: "request", method: "POST", url: `${orderUrl}/check` },
          urls: [subjectCheckUrl],
        },
      ]),
    );
    throw new Error("timeout");
  });
  await expect(
    service.execute({
      id: "subject-1",
      provider: "stripe",
      email: "owner@example.test",
      ecommerceModule: { orders: checkoutOrders.map(({ id }) => ({ id })) },
    }),
  ).rejects.toThrow("timeout");
  expect(checkoutOrders[0]).toMatchObject({
    type: "history",
    status: "paying",
  });
});

it("keeps every unsent intent prepared when recovery observer registration fails", async () => {
  jest.clearAllMocks();
  const { service, checkoutOrders } = createTestContext({
    productType: "one_off",
    checkoutOrderIds: ["first", "second"],
    currencyByOrderId: { first: "usd", second: "eur" },
  });
  const intents = new Map(
    ["first-intent", "second-intent"].map((id) => [
      id,
      { id, amount: 100, status: "requires_payment_method" },
    ]),
  );
  for (const intent of intents.values()) {
    mockBillingModulePaymentIntentCreate.mockResolvedValueOnce(intent);
  }
  (
    service.modules.ecommerce.order.paymentIntent.findById as jest.Mock
  ).mockImplementation(async ({ id }) => intents.get(id));
  mockBillingModulePaymentIntentUpdate.mockImplementation(async ({ id, data }) =>
    Object.assign(intents.get(id)!, data),
  );
  (
    service.modules.ecommerce.order.paymentIntent.prepareCheckoutDispatch as jest.Mock
  ).mockImplementation(async (dispatch) => {
    Object.assign(intents.get(dispatch.id)!, { dispatch });
  });
  mockBroadcastChannelPushMessage.mockRejectedValueOnce(
    new Error("observer-failed"),
  );
  await expect(
    service.execute({
      id: "subject-1",
      provider: "stripe",
      email: "owner@example.test",
      ecommerceModule: { orders: checkoutOrders.map(({ id }) => ({ id })) },
    }),
  ).rejects.toThrow("observer-failed");
  expect(mockBillingModulePaymentIntentProvider).not.toHaveBeenCalled();
  expect([...intents.values()]).toMatchObject([
    {
      id: "first-intent",
      amount: 100,
      status: "requires_payment_method",
      dispatch: {
        provider: "stripe",
        currencyId: "usd",
        metadata: { ecommerceModule: { orders: [{ id: "first" }] } },
      },
    },
    {
      id: "second-intent",
      amount: 100,
      status: "requires_payment_method",
      dispatch: {
        provider: "stripe",
        currencyId: "eur",
        metadata: { ecommerceModule: { orders: [{ id: "second" }] } },
      },
    },
  ]);
  expect(checkoutOrders).toEqual([
    expect.objectContaining({ id: "first", type: "history", status: "paying" }),
    expect.objectContaining({
      id: "second",
      type: "history",
      status: "paying",
    }),
  ]);
});
