/**
 * BDD Suite: checkout recovery through the Observer middleware.
 * Given: checkout registers order and payment observers.
 * When: a direct order check or a payment webhook runs.
 * Then: the observer rechecks the subject after the order reaches its new status.
 */
import {
  createTestContext,
  mockBillingModulePaymentIntentCreate,
  mockBillingModulePaymentIntentProvider,
  mockBroadcastChannelPushMessage,
  mockEcommerceOrderUpdate,
} from "@sps/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/order/checkout.fixture";
import { Hono } from "hono";
import { ObserverMiddleware } from "@sps/middlewares";
import { Handler as OrderCheckHandler } from "@sps/ecommerce/models/order/backend/app/api/src/lib/controller/startup/find-by-id/check";

type OrderService = ConstructorParameters<typeof OrderCheckHandler>[0];

const mockObserverChannelFind = jest.fn();
const mockObserverMessageFind = jest.fn();
const mockObserverMessageDelete = jest.fn();
const mockObserverFetch = jest.fn();
const mockObserverError = jest.fn();

jest.mock("@hono/bun", () => ({ upgradeWebSocket: jest.fn() }));

jest.mock("@sps/broadcast/models/channel/sdk/server", () => ({
  api: {
    pushMessage: (...args: unknown[]) =>
      mockBroadcastChannelPushMessage(...args),
    find: (...args: unknown[]) => mockObserverChannelFind(...args),
    messageFind: (...args: unknown[]) => mockObserverMessageFind(...args),
  },
}));

jest.mock("@sps/broadcast/models/message/sdk/server", () => ({
  api: { delete: (...args: unknown[]) => mockObserverMessageDelete(...args) },
}));

jest.mock("@sps/backend-utils", () => ({
  ...jest.requireActual("@sps/backend-utils"),
  fetchOutboundUrl: (...args: unknown[]) => mockObserverFetch(...args),
  getHttpErrorType: (error: Error) => ({ status: 500, message: error.message }),
  logger: { error: (...args: unknown[]) => mockObserverError(...args) },
}));

jest.mock(
  "@sps/ecommerce/models/order/backend/app/api/src/lib/controller/singlepage/update",
  () => ({
    Handler: class {
      async onPaymentStatusUpdated() {}
    },
  }),
);

beforeEach(() => jest.clearAllMocks());

it.each([
  { resume: false, paymentStatus: "succeeded", orderStatus: "paid" },
  { resume: false, paymentStatus: "failed", orderStatus: "canceling" },
  { resume: true, paymentStatus: "succeeded", orderStatus: "paid" },
])(
  "dispatches Subject fulfillment from a direct Order check, resume=$resume, payment=$paymentStatus",
  async ({ resume, paymentStatus, orderStatus }) => {
    const { service, checkoutOrders, transactionActive } = createTestContext({
      productType: "one_off",
    });
    const order = checkoutOrders[0];
    if (resume) {
      (
        service.modules.ecommerce.order.ordersToBillingModulePaymentIntents
          .findSelection as jest.Mock
      ).mockResolvedValue([
        {
          id: "legacy-link",
          orderId: order.id,
          billingModulePaymentIntentId: "payment-intent-1",
        },
      ]);
      (
        service.modules.ecommerce.order.paymentIntent.find as jest.Mock
      ).mockResolvedValue([{ id: "payment-intent-1", status: "processing" }]);
      (service.modules.billing.invoice.find as jest.Mock).mockResolvedValue([
        {
          id: "invoice-1",
          status: "open",
          provider: "paykeeper",
          paymentUrl: "https://pay.test/invoice-1",
        },
      ]);
    }
    await service.execute({
      id: "subject-1",
      provider: "stripe",
      email: "owner@example.test",
      ecommerceModule: { orders: [{ id: order.id }] },
    });
    const messages = mockBroadcastChannelPushMessage.mock.calls.map(
      ([input], index) => ({
        id: `observer-${index}`,
        expiresAt: input.data.expiresAt,
        payload: input.data.payload,
      }),
    );
    expect(
      messages.map((message) => JSON.parse(message.payload).trigger),
    ).toEqual([
      {
        type: "request",
        method: "POST",
        url: `http://localhost:4000/api/rbac/subjects/ecommerce-module/orders/payment-intents/${resume ? "paykeeper" : "stripe"}/webhook`,
      },
      {
        type: "request",
        method: "PATCH",
        url: `http://localhost:4000/api/ecommerce/orders/${order.id}`,
      },
      {
        type: "request",
        method: "POST",
        url: `http://localhost:4000/api/ecommerce/orders/${order.id}/check`,
      },
    ]);
    if (resume) {
      expect(mockBillingModulePaymentIntentProvider).not.toHaveBeenCalled();
      expect(mockBillingModulePaymentIntentCreate).not.toHaveBeenCalled();
    }
    mockObserverChannelFind.mockResolvedValue([{ id: "observer-channel" }]);
    mockObserverMessageFind.mockResolvedValue(messages);
    let completePipeline!: () => void;
    const pipelineCompleted = new Promise<void>((resolve) => {
      completePipeline = resolve;
    });
    mockObserverMessageDelete.mockImplementation(async () => {
      completePipeline();
      return {};
    });
    const subjectFulfillment = jest.fn(async () => {
      expect(transactionActive()).toBe(false);
      expect(order.status).toBe(orderStatus);
    });
    const app = new Hono();
    app.use(new ObserverMiddleware().init());
    app.post("/api/rbac/subjects/subject-1/check", async (context) => {
      await subjectFulfillment();
      return context.json({ data: { ok: true } });
    });
    const check = new OrderCheckHandler({
      deliverConfirmedWork: jest.fn(),
      findById: async () => ({ ...order, updatedAt: new Date().toISOString() }),
      ordersToBillingModulePaymentIntents: {
        findSelection: async () => [
          { billingModulePaymentIntentId: "payment-intent-1" },
        ],
      },
      paymentIntent: {
        prepareCheckoutDispatch: jest.fn(),
        findById: async () => ({
          id: "payment-intent-1",
          status: paymentStatus,
        }),
      },
      completePaymentStatus: async () => {
        Object.assign(order, { status: "paid" });
        return { ...order };
      },
      transitionPaymentStatus: async () => {
        Object.assign(order, { status: "canceling" });
        return { ...order };
      },
    } as unknown as OrderService);
    app.post("/api/ecommerce/orders/:uuid/check", (context, next) =>
      check.execute(context, next),
    );
    mockObserverFetch.mockImplementation((url, init) => app.request(url, init));
    const response = await app.request(
      `/api/ecommerce/orders/${order.id}/check`,
      { method: "POST" },
    );
    await pipelineCompleted;
    expect(response.status).toBe(200);
    expect(subjectFulfillment).toHaveBeenCalledTimes(1);
    expect(mockObserverFetch).toHaveBeenCalledWith(
      "http://localhost:4000/api/rbac/subjects/subject-1/check",
      expect.objectContaining({
        method: "POST",
        headers: { "X-RBAC-SECRET-KEY": "test-rbac-secret" },
      }),
      { allowServiceOrigins: true },
    );
    expect(mockObserverMessageDelete).toHaveBeenCalledWith(
      expect.objectContaining({ id: "observer-2" }),
    );
    expect(mockEcommerceOrderUpdate).toHaveBeenCalledTimes(1);
    expect(mockObserverError).not.toHaveBeenCalled();
  },
);

it("fulfills through the webhook pipeline after an earlier pending check consumed its observer", async () => {
  const { service, checkoutOrders } = createTestContext({
    productType: "one_off",
  });
  const order = checkoutOrders[0];
  await service.execute({
    id: "subject-1",
    provider: "stripe",
    email: "owner@example.test",
    ecommerceModule: { orders: [{ id: order.id }] },
  });
  let messages = mockBroadcastChannelPushMessage.mock.calls.map(
    ([input], index) => ({
      id: `observer-${index}`,
      expiresAt: input.data.expiresAt,
      payload: input.data.payload,
    }),
  );
  expect(
    JSON.parse(messages[0].payload).pipe.map(
      (step: { url: string }) => step.url,
    ),
  ).toEqual([
    `http://localhost:4000/api/ecommerce/orders/${order.id}/check`,
    "http://localhost:4000/api/rbac/subjects/subject-1/check",
  ]);
  mockObserverChannelFind.mockResolvedValue([{ id: "observer-channel" }]);
  mockObserverMessageFind.mockImplementation(async () => [...messages]);
  let earlyCheckComplete!: () => void;
  const earlyCheckCompleted = new Promise<void>((resolve) => {
    earlyCheckComplete = resolve;
  });
  let webhookComplete!: () => void;
  const webhookCompleted = new Promise<void>((resolve) => {
    webhookComplete = resolve;
  });
  mockObserverMessageDelete.mockImplementation(async ({ id }) => {
    messages = messages.filter((message) => message.id !== id);
    if (id === "observer-2") {
      earlyCheckComplete();
    }
    if (id === "observer-0") {
      webhookComplete();
    }
    return {};
  });
  let paymentStatus = "processing";
  const fulfillment = jest.fn();
  const subjectCheckStatuses: string[] = [];
  const app = new Hono();
  app.use(new ObserverMiddleware().init());
  app.post("/api/rbac/subjects/subject-1/check", (context) => {
    subjectCheckStatuses.push(order.status);
    if (order.status === "paid") {
      fulfillment();
    }
    return context.json({ data: { ok: true } });
  });
  const check = new OrderCheckHandler({
    deliverConfirmedWork: jest.fn(),
    findById: async () => ({ ...order, updatedAt: new Date().toISOString() }),
    ordersToBillingModulePaymentIntents: {
      findSelection: async () => [
        { billingModulePaymentIntentId: "payment-intent-1" },
      ],
    },
    paymentIntent: {
      prepareCheckoutDispatch: jest.fn(),
      findById: async () => ({
        id: "payment-intent-1",
        status: paymentStatus,
      }),
    },
    completePaymentStatus: async () => {
      Object.assign(order, { status: "paid" });
      return { ...order };
    },
  } as unknown as OrderService);
  app.post("/api/ecommerce/orders/:uuid/check", (context, next) =>
    check.execute(context, next),
  );
  app.post(
    "/api/rbac/subjects/ecommerce-module/orders/payment-intents/stripe/webhook",
    (context) => context.json({ data: { ok: true } }),
  );
  mockObserverFetch.mockImplementation((url, init) => app.request(url, init));
  const early = await app.request(`/api/ecommerce/orders/${order.id}/check`, {
    method: "POST",
  });
  await earlyCheckCompleted;
  expect(early.status).toBe(200);
  expect(order.status).toBe("paying");
  expect(fulfillment).not.toHaveBeenCalled();
  expect(messages.map((message) => message.id)).toEqual([
    "observer-0",
    "observer-1",
  ]);
  paymentStatus = "succeeded";
  const webhook = await app.request(
    "/api/rbac/subjects/ecommerce-module/orders/payment-intents/stripe/webhook",
    { method: "POST" },
  );
  await webhookCompleted;
  expect(webhook.status).toBe(200);
  expect(
    mockObserverMessageDelete.mock.calls.filter(
      ([item]) => item.id === "observer-0",
    ),
  ).toHaveLength(1);
  expect(order.status).toBe("paid");
  expect(subjectCheckStatuses).toEqual(["paying", "paid"]);
  expect(fulfillment).toHaveBeenCalledTimes(1);
  expect(mockEcommerceOrderUpdate).toHaveBeenCalledTimes(1);
  expect(mockObserverError).not.toHaveBeenCalled();
});
