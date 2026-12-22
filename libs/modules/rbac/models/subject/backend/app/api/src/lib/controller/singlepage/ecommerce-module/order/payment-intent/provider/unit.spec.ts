import { Service as Dispatch } from "../../../../../../service/singlepage/ecommerce/order/payment-dispatch";
/**
 * BDD Suite: payment-intent payment creation gate.
 *
 * Given: the payment-intent service decides which providers ALLOWED_BILLING_SERVICE_PROVIDERS allows.
 * When: a payment is created for a payment intent through a provider.
 * Then: a provider outside the list is refused with 400, and a listed provider creates its invoice as before.
 */

const mockPaymentIntentsToCurrenciesCreate = jest.fn();

jest.mock("@sps/shared-utils", () => {
  const actual = jest.requireActual("@sps/shared-utils");

  return {
    ...actual,
    API_SERVICE_URL: "http://api.test",
    RBAC_SECRET_KEY: "test-rbac-secret",
    STRIPE_SECRET_KEY: "sk_test_fixture",
    STRIPE_RETURN_URL: "https://checkout.example.test/return",
  };
});

jest.mock("@sps/billing/models/payment-intent/sdk/server", () => ({
  api: { update: jest.fn() },
}));

jest.mock("@sps/billing/models/invoice/sdk/server", () => ({
  api: { create: jest.fn() },
}));

jest.mock(
  "@sps/billing/relations/payment-intents-to-invoices/sdk/server",
  () => ({
    api: { create: jest.fn() },
  }),
);

jest.mock(
  "@sps/billing/relations/payment-intents-to-currencies/sdk/server",
  () => ({
    api: {
      create: (...args: unknown[]) =>
        mockPaymentIntentsToCurrenciesCreate(...args),
    },
  }),
);

import { Service as PaymentIntent } from "@sps/billing/models/payment-intent/backend/app/api/src/lib/service";
import { Hono } from "hono";
import { Handler } from "./index";

describe("Given: the payment-intent provider handler", () => {
  const paymentIntent = {
    id: "payment-intent-1",
    amount: 100,
    status: "requires_payment_method",
    type: "one_off",
  };

  function createService(props: { allowedProviders: string[] }) {
    return {
      paymentProviderPrecision:
        PaymentIntent.prototype.paymentProviderPrecision,
      cardInvoiceProvider: PaymentIntent.prototype.cardInvoiceProvider,
      validateCheckoutProvider:
        PaymentIntent.prototype.validateCheckoutProvider,
      stripeCheckoutAmounts: (PaymentIntent.prototype as any)
        .stripeCheckoutAmounts,
      isProviderAllowed: jest.fn((params: { provider: string }) => {
        return props.allowedProviders.includes(params.provider);
      }),
      findById: jest.fn().mockResolvedValue(paymentIntent),
      dummy: jest.fn(),
      stripe: jest.fn(),
      claimCheckoutDispatch: jest.fn().mockResolvedValue(true),
      markCheckoutExposed: jest.fn(),
      settleFreePayment: jest.fn(),
      module: {
        paymentIntentsToInvoices: { find: jest.fn() },
        invoice: { find: jest.fn() },
        currency: {
          findById: jest.fn().mockResolvedValue({
            id: "currency-1",
            slug: "usd",
          }),
        },
      },
    };
  }

  function createPayment(props: {
    service: ReturnType<typeof createService>;
    provider: string;
  }) {
    const app = new Hono();

    app.post("/:uuid/:provider", (c) => {
      return new Handler(new Dispatch(props.service as any)).execute(
        c,
        undefined,
      );
    });

    const body = new FormData();
    body.set(
      "data",
      JSON.stringify({
        currencyId: "currency-1",
        metadata: { email: "buyer@example.com" },
      }),
    );

    return app.request(`/${paymentIntent.id}/${props.provider}`, {
      method: "POST",
      body,
    });
  }

  it.each(["stripe", "paykeeper", "dummy"])(
    "settles a free %s checkout during creation",
    async (provider) => {
      const service = createService({ allowedProviders: [provider] });
      const freeIntent = { ...paymentIntent, amount: 0 };
      const paidIntent = { ...freeIntent, status: "succeeded" };
      service.findById.mockResolvedValue(freeIntent);
      service.settleFreePayment.mockResolvedValue(paidIntent);
      const response = await createPayment({ service, provider });
      expect(response.status).toBe(201);
      await expect(response.json()).resolves.toEqual({ data: paidIntent });
      expect(service.settleFreePayment).toHaveBeenCalledWith(
        freeIntent.id,
        provider,
      );
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it.each(["0xprocessing", "telegram-star"])(
    "rejects a wrong currency before sending a positive %s checkout",
    async (provider) => {
      const service = createService({ allowedProviders: [provider] });
      service.module.currency.findById.mockResolvedValue({
        id: "currency-1",
        slug: "eur",
      });
      const response = await createPayment({ service, provider });
      expect(response.status).toBe(400);
      expect(service.claimCheckoutDispatch).not.toHaveBeenCalled();
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["stripe", { email: "" }, "usd", "Email is required"],
    [
      "paykeeper",
      { email: "buyer@example.test" },
      "usd",
      "supports RUB payments only",
    ],
    ["telegram-star", { account: "  " }, "xtr", "Telegram account is required"],
    [
      "cloudpayments",
      { email: "buyer@example.test" },
      "xtr",
      "currency is unsupported",
    ],
  ] as const)(
    "leaves a prepared %s payment unclaimed when its saved input is invalid",
    async (provider, metadata, currency, reason) => {
      const service = createService({ allowedProviders: [provider] });
      service.findById.mockResolvedValue({
        ...paymentIntent,
        checkoutDispatchState: "prepared",
        checkoutProvider: provider,
        checkoutCurrencyId: "currency-1",
        checkoutMetadata: metadata,
      });
      service.module.currency.findById.mockResolvedValue({
        id: "currency-1",
        slug: currency,
      });

      const response = await createPayment({ service, provider });

      expect(response.status).toBe(400);
      await expect(response.text()).resolves.toContain(reason);
      expect(service.claimCheckoutDispatch).not.toHaveBeenCalled();
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it("returns a conflict without dispatching an unconfirmed attempt again", async () => {
    const service = createService({ allowedProviders: ["stripe"] });
    service.findById.mockResolvedValue({
      ...paymentIntent,
      checkoutDispatchState: "dispatching",
      checkoutProvider: "stripe",
      checkoutCurrencyId: "currency-1",
      checkoutMetadata: { email: "buyer@example.test" },
    });
    service.module.paymentIntentsToInvoices.find.mockResolvedValue([]);

    const response = await createPayment({ service, provider: "stripe" });

    expect(response.status).toBe(409);
    expect(service.claimCheckoutDispatch).not.toHaveBeenCalled();
    expect(service.stripe).not.toHaveBeenCalled();
  });

  it("returns an already delivered Telegram invoice without sending a second message", async () => {
    const service = createService({ allowedProviders: ["telegram-star"] });
    service.findById.mockResolvedValue({
      ...paymentIntent,
      checkoutProvider: "telegram-star",
      checkoutDispatchState: "exposed",
      checkoutMetadata: { account: "channel" },
      checkoutCurrencyId: "currency-1",
    });
    service.claimCheckoutDispatch.mockResolvedValue(false);
    service.module.currency.findById.mockResolvedValue({
      id: "currency-1",
      slug: "xtr",
    });
    const invoice = {
      id: "invoice-1",
      provider: "telegram-star",
      status: "open",
      paymentUrl: "",
    };
    service.module.paymentIntentsToInvoices.find.mockResolvedValue([
      { invoiceId: invoice.id },
    ]);
    service.module.invoice.find.mockResolvedValue([invoice]);
    const response = await createPayment({
      service,
      provider: "telegram-star",
    });
    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toEqual({ data: invoice });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("uses frozen checkout terms and omits recovery fields from a durable provider response", async () => {
    const service = createService({ allowedProviders: ["stripe"] });
    const durable = {
      ...paymentIntent,
      checkoutDispatchState: "prepared",
      checkoutProvider: "stripe",
      checkoutCurrencyId: "original-currency",
      checkoutMetadata: {
        email: "original@example.test",
        ecommerceModule: { orders: [{ id: "private-order" }] },
      },
      checkoutDispatchStartedAt: null as Date | null,
    };
    let saved = durable;
    const paymentIntentService = new PaymentIntent({
      withPaymentIntentLock: async (_id: string, run: () => Promise<unknown>) =>
        run(),
      consumeFirstByField: async (
        _field: string,
        id: string,
        data: Partial<typeof durable>,
      ) => {
        if (id !== saved.id) return null;
        saved = { ...saved, ...data };
        return saved;
      },
    } as any);
    service.findById.mockImplementation(async () => saved);
    service.claimCheckoutDispatch.mockImplementation(
      paymentIntentService.claimCheckoutDispatch.bind(paymentIntentService),
    );
    service.markCheckoutExposed.mockImplementation(
      paymentIntentService.markCheckoutExposed.bind(paymentIntentService),
    );
    service.module.currency.findById.mockImplementation(async ({ id }) =>
      id === durable.checkoutCurrencyId ? { id, slug: "eur" } : null,
    );
    service.module.paymentIntentsToInvoices.find.mockResolvedValue([]);
    service.stripe.mockImplementation(async ({ entity }) => entity);

    const response = await createPayment({ service, provider: "stripe" });
    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toEqual({ data: paymentIntent });
    expect(service.stripe).toHaveBeenCalledWith(
      expect.objectContaining({
        email: "original@example.test",
        currency: "eur",
        entity: {
          ...durable,
          checkoutDispatchState: "dispatching",
          checkoutDispatchStartedAt: expect.any(Date),
        },
      }),
    );
    expect(saved).toEqual({
      ...durable,
      checkoutDispatchState: "exposed",
      checkoutDispatchStartedAt: expect.any(Date),
    });

    const retry = await createPayment({ service, provider: "stripe" });
    expect(retry.status).toBe(409);
    expect(service.stripe).toHaveBeenCalledTimes(1);
  });

  const fetchMock = jest.fn();
  const originalFetch = global.fetch;

  beforeEach(() => {
    mockPaymentIntentsToCurrenciesCreate.mockReset();
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ data: {} })));
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    global.fetch = originalFetch;
  });

  /**
   * BDD Scenario
   *
   * Given: the list leaves dummy out.
   * When: a payment is created through dummy.
   * Then: it answers 400 and never reaches the dummy branch.
   */
  it("Then: refuses a provider the list leaves out", async () => {
    const service = createService({ allowedProviders: ["stripe"] });

    const response = await createPayment({ service, provider: "dummy" });

    expect(response.status).toBe(400);
    await expect(response.text()).resolves.toContain(
      "Provider dummy is not allowed",
    );
    expect(service.isProviderAllowed).toHaveBeenCalledWith({
      provider: "dummy",
    });
    expect(service.dummy).not.toHaveBeenCalled();
  });

  /**
   * BDD Scenario
   *
   * Given: the list names dummy.
   * When: the provider confirms the invoice during creation.
   * Then: checkout returns its paid invoice.
   */
  it("returns the invoice confirmed by the configured dummy provider", async () => {
    const service = createService({ allowedProviders: ["dummy"] });
    const invoice = { id: "invoice-1", status: "paid", provider: "dummy" };
    service.dummy.mockResolvedValue(invoice);

    const response = await createPayment({ service, provider: "dummy" });

    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toEqual({ data: invoice });
    expect(service.dummy).toHaveBeenCalledWith({
      entity: paymentIntent,
      action: "create",
    });

    expect(fetchMock).not.toHaveBeenCalled();
  });
});
