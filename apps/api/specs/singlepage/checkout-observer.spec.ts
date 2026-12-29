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
} from "@sps/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/order/checkout/fixture";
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
    findByIdMessageFind: (...args: unknown[]) =>
      mockObserverMessageFind(...args),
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
    expect(order.status).toBe("paying");
    let messages = mockBroadcastChannelPushMessage.mock.calls.map(
      ([input], index) => ({
        id: `observer-${index}`,
        expiresAt: input.data.expiresAt,
        payload: input.data.payload,
      }),
    );
    expect(
      messages.map((message) => JSON.parse(message.payload).trigger),
    ).toEqual(
      expect.arrayContaining([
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
      ]),
    );
    expect(messages).toHaveLength(3);
    if (resume) {
      expect(mockBillingModulePaymentIntentProvider).not.toHaveBeenCalled();
      expect(mockBillingModulePaymentIntentCreate).not.toHaveBeenCalled();
    }
    mockObserverChannelFind.mockResolvedValue([{ id: "observer-channel" }]);
    mockObserverMessageFind.mockImplementation(async () => [...messages]);
    let completePipeline!: () => void;
    const pipelineCompleted = new Promise<void>((resolve) => {
      completePipeline = resolve;
    });
    mockObserverMessageDelete.mockImplementation(async ({ id }) => {
      messages = messages.filter((message) => message.id !== id);
      completePipeline();
      return {};
    });
    const subjectChecks: {
      status: string;
      transactionActive: boolean;
      secret: string | undefined;
    }[] = [];
    const app = new Hono();
    app.use(new ObserverMiddleware().init());
    app.post("/api/rbac/subjects/subject-1/check", (context) => {
      subjectChecks.push({
        status: order.status,
        transactionActive: transactionActive(),
        secret: context.req.header("X-RBAC-SECRET-KEY"),
      });
      return context.json({ data: { ok: true } });
    });
    const check = new OrderCheckHandler({
      deliverConfirmedWork: jest.fn(),
      paymentEffects: { recoverReceipt: jest.fn() },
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
    expect(order.status).toBe(orderStatus);
    expect(subjectChecks).toEqual([
      {
        status: orderStatus,
        transactionActive: false,
        secret: "test-rbac-secret",
      },
    ]);
    const repeated = await app.request(
      `/api/ecommerce/orders/${order.id}/check`,
      { method: "POST" },
    );
    expect(repeated.status).toBe(200);
    expect(order.status).toBe(orderStatus);
    expect(subjectChecks).toHaveLength(1);
  },
);

it("fulfills through the webhook pipeline after an earlier pending check consumed its observer", async () => {
  const { service, checkoutOrders, transactionActive } = createTestContext({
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
  const orderCheckPath = `/api/ecommerce/orders/${order.id}/check`;
  const webhookPath =
    "/api/rbac/subjects/ecommerce-module/orders/payment-intents/stripe/webhook";
  const remainingTriggerUrls = () =>
    messages.map((message) => JSON.parse(message.payload).trigger.url);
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
    const remaining = remainingTriggerUrls();
    if (!remaining.includes(`http://localhost:4000${orderCheckPath}`)) {
      earlyCheckComplete();
    }
    if (!remaining.includes(`http://localhost:4000${webhookPath}`)) {
      webhookComplete();
    }
    return {};
  });
  let paymentStatus = "processing";
  const subjectChecks: { status: string; transactionActive: boolean }[] = [];
  const app = new Hono();
  app.use(new ObserverMiddleware().init());
  app.post("/api/rbac/subjects/subject-1/check", (context) => {
    subjectChecks.push({
      status: order.status,
      transactionActive: transactionActive(),
    });
    return context.json({ data: { ok: true } });
  });
  const check = new OrderCheckHandler({
    deliverConfirmedWork: jest.fn(),
    paymentEffects: { recoverReceipt: jest.fn() },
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
  app.post(webhookPath, (context) => context.json({ data: { ok: true } }));
  mockObserverFetch.mockImplementation((url, init) => app.request(url, init));
  const early = await app.request(orderCheckPath, {
    method: "POST",
  });
  await earlyCheckCompleted;
  expect(early.status).toBe(200);
  expect(order.status).toBe("paying");
  expect(subjectChecks).toEqual([
    { status: "paying", transactionActive: false },
  ]);
  expect(remainingTriggerUrls().sort()).toEqual(
    [
      `http://localhost:4000/api/ecommerce/orders/${order.id}`,
      `http://localhost:4000${webhookPath}`,
    ].sort(),
  );
  paymentStatus = "succeeded";
  const webhook = await app.request(webhookPath, { method: "POST" });
  await webhookCompleted;
  expect(webhook.status).toBe(200);
  expect(order.status).toBe("paid");
  expect(remainingTriggerUrls()).toEqual([
    `http://localhost:4000/api/ecommerce/orders/${order.id}`,
  ]);
  const repeated = await app.request(webhookPath, { method: "POST" });
  expect(repeated.status).toBe(200);
  expect(order.status).toBe("paid");
  expect(subjectChecks).toEqual([
    { status: "paying", transactionActive: false },
    { status: "paid", transactionActive: false },
  ]);
  expect(mockObserverError).not.toHaveBeenCalled();
});
