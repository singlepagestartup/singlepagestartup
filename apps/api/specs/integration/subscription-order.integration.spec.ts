/**
 * BDD Suite: Paid subscription orders.
 * Given: a buyer and seller with a paid subscription order.
 * When: the buyer cancels renewal or either party opens support.
 * Then: the paid period remains intact and the order has one private support thread.
 */
import { strict as assert } from "node:assert";
import { randomUUID } from "node:crypto";
import { Table as Currency } from "@sps/billing/models/currency/backend/repository/database";
import { Table as Invoice } from "@sps/billing/models/invoice/backend/repository/database";
import { Table as PaymentIntent } from "@sps/billing/models/payment-intent/backend/repository/database";
import { Table as PaymentIntentCurrency } from "@sps/billing/relations/payment-intents-to-currencies/backend/repository/database";
import { Table as PaymentIntentInvoice } from "@sps/billing/relations/payment-intents-to-invoices/backend/repository/database";
import { Table as Order } from "@sps/ecommerce/models/order/backend/repository/database";
import { Table as OrderPaymentIntent } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/backend/repository/database";
import { Provider as KvProvider } from "@sps/providers-kv";
import { IsAuthorizedMiddleware } from "@sps/middlewares";
import { signJwt } from "@sps/backend-utils";
import { bootstrap as bootstrapSubjectProfiles } from "@sps/rbac/relations/subjects-to-social-module-profiles/backend/app/api/src/lib/bootstrap";
import { route as subjectProfilesRoute } from "@sps/rbac/relations/subjects-to-social-module-profiles/sdk/model";
import { route as subjectRoute } from "@sps/rbac/models/subject/sdk/model";
import {
  createAppAssembly,
  ExceptionFilter,
  registerRecordRoute,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import {
  DATABASE_OPTIONS,
  KV_PROVIDER,
  RBAC_JWT_SECRET,
} from "@sps/shared-utils";
import { bootstrap as bootstrapProfiles } from "@sps/social/models/profile/backend/app/api/src/lib/bootstrap";
import { route as profilesRoute } from "@sps/social/models/profile/sdk/model";
import { bootstrap as bootstrapMessages } from "@sps/social/models/message/backend/app/api/src/lib/bootstrap";
import { Table as Message } from "@sps/social/models/message/backend/repository/database";
import {
  PLACED_ORDER_SUPPORT_MESSAGE_VARIANT,
  route as messagesRoute,
} from "@sps/social/models/message/sdk/model";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import {
  bootstrap,
  configureSubjectRecordAccess,
} from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import { criteria } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/customer-work/utils";

jest.mock("@hono/bun", () => ({ upgradeWebSocket: jest.fn() }));

async function withRollback(run: () => Promise<void>) {
  expect(["localhost", "127.0.0.1", "::1"]).toContain(DATABASE_OPTIONS.host);
  const rollback = new Error("Rollback subscription order fixtures");
  try {
    await withConsistencyTransaction(getDrizzle({}), async () => {
      await run();
      throw rollback;
    });
  } catch (error) {
    if (error !== rollback) {
      throw error;
    }
    return;
  }
  throw new Error("Subscription order fixtures were not rolled back");
}

async function fixture() {
  assert(RBAC_JWT_SECRET);
  const jwtSecret = RBAC_JWT_SECRET;
  const assembly = createAppAssembly();
  configureSubjectRecordAccess(assembly);
  const [
    { app, service },
    { app: subjectProfiles },
    { app: profiles },
    { app: messages, service: messageService },
  ] = await Promise.all([
    bootstrap(assembly),
    bootstrapSubjectProfiles(assembly),
    bootstrapProfiles(assembly),
    bootstrapMessages(assembly),
  ]);
  const messageConfig = messageService.repository.configuration?.repository;
  assert(messageConfig);
  registerRecordRoute(messagesRoute, messageConfig);
  const authorizationApi = new Hono().route(subjectRoute, app.hono);
  const genericMessages = new Hono();
  const exceptionFilter = new ExceptionFilter();
  genericMessages.onError((error, context) =>
    exceptionFilter.catch(error, context),
  );
  genericMessages.use(
    new IsAuthorizedMiddleware({
      dispatchAuthorizationRequest: async (url, init) =>
        authorizationApi.request(url.pathname + url.search, init),
    }).init(),
  );
  genericMessages.route(messagesRoute, messages.hono);
  const profileApi = new Hono()
    .route(subjectProfilesRoute, subjectProfiles.hono)
    .route(profilesRoute, profiles.hono);
  jest.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const request = new Request(input, init);
    const path = new URL(request.url).pathname;
    if (
      request.method !== "GET" ||
      (path !== subjectProfilesRoute && !path.startsWith(`${profilesRoute}/`))
    ) {
      throw new Error(
        `Unexpected SDK request for the order fixture: ${request.method} ${path}`,
      );
    }
    return profileApi.fetch(request);
  });
  const { ecommerce, social } = service.modules;
  const { identity, subjectsToIdentities, subjectsToSocialModuleProfiles } =
    service.module;
  const db = service.repository.db;
  async function actor() {
    const subject = await service.create({ data: {} });
    const login = await identity.create({
      data: { email: `${subject.id}@example.invalid` },
    });
    await subjectsToIdentities.create({
      data: { subjectId: subject.id, identityId: login.id },
    });
    const profile = await social.profile.create({ data: {} });
    await subjectsToSocialModuleProfiles.create({
      data: { subjectId: subject.id, socialModuleProfileId: profile.id },
    });
    const token = await signJwt(
      { subjectId: subject.id, type: "access", lifetimeInSeconds: 300 },
      jwtSecret,
    );
    return { subjectId: subject.id, profileId: profile.id, token };
  }
  const buyer = await actor();
  const seller = await actor();
  const stranger = await actor();
  const store = await ecommerce.store.create({ data: {} });
  await service.module.subjectsToEcommerceModuleStores.create({
    data: {
      subjectId: seller.subjectId,
      ecommerceModuleStoreId: store.id,
      variant: "owner",
    },
  });
  const product = await ecommerce.product.create({
    data: { kind: "digital", type: "subscription" },
  });
  const [currency] = await db
    .insert(Currency)
    .values({
      slug: `test-${randomUUID()}`,
      title: "Fixture currency",
      symbol: "¤",
    })
    .returning();
  const [intent] = await db
    .insert(PaymentIntent)
    .values({
      amount: 100,
      status: "succeeded",
      type: "one_off",
      checkoutProvider: "dummy",
    })
    .returning();
  await db.insert(PaymentIntentCurrency).values({
    paymentIntentId: intent.id,
    currencyId: currency.id,
  });
  const [invoice] = await db
    .insert(Invoice)
    .values({ amount: 100, status: "paid", provider: "dummy" })
    .returning();
  await db.insert(PaymentIntentInvoice).values({
    paymentIntentId: intent.id,
    invoiceId: invoice.id,
  });
  const endsAt = new Date(Date.now() + 12 * 60 * 60 * 1000);
  const [order] = await db
    .insert(Order)
    .values({
      type: "history",
      status: "delivered",
      subscriptionPeriodInvoiceId: invoice.id,
      subscriptionPeriodStartsAt: new Date(
        Date.now() - 27 * 24 * 60 * 60 * 1000,
      ),
      subscriptionPeriodEndsAt: endsAt,
    })
    .returning();
  await db.insert(OrderPaymentIntent).values({
    orderId: order.id,
    billingModulePaymentIntentId: intent.id,
  });
  await ecommerce.storesToOrders.create({
    data: { orderId: order.id, storeId: store.id },
  });
  await ecommerce.ordersToProducts.createSelection({
    data: { orderId: order.id, productId: product.id, quantity: 1 },
  });
  await service.module.subjectsToEcommerceModuleOrders.create({
    data: { subjectId: buyer.subjectId, ecommerceModuleOrderId: order.id },
  });

  function request(
    { subjectId, token }: Awaited<ReturnType<typeof actor>>,
    path: string,
    body?: Record<string, unknown> | FormData,
  ) {
    const form = body instanceof FormData;
    return app.hono.request(`/${subjectId}${path}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body && !form && { "Content-Type": "application/json" }),
      },
      method: body ? "POST" : "GET",
      body: form ? body : body && JSON.stringify({ data: body }),
    });
  }
  const orderPath = `/ecommerce-module/orders`;
  const detailQuery = new URLSearchParams({
    includeCustomerDetails: "true",
    includePurchaseDetails: "true",
    "filters[and]": JSON.stringify([
      { column: "id", method: "eq", value: order.id },
    ]),
  });
  return {
    buyer,
    seller,
    stranger,
    order,
    product,
    invoice,
    intent,
    request,
    orderPath,
    detailPath: `${orderPath}?${detailQuery}`,
    genericMessages,
    service,
  };
}

async function responseData(response: Response, expectedStatus = 200) {
  const body = await response.json();
  assert.equal(response.status, expectedStatus, body.error);
  return body.data;
}

afterEach(() => {
  jest.restoreAllMocks();
});

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) {
    kv.client.disconnect();
  }
});

it("cancels a paid dummy renewal without changing the paid period or creating another successor", async () => {
  await withRollback(async () => {
    const {
      buyer,
      stranger,
      order,
      product,
      invoice,
      intent,
      request,
      detailPath,
      service,
    } = await fixture();
    const db = service.repository.db;
    const [next] = await db
      .insert(Order)
      .values({
        subscriptionSourceOrderId: order.id,
        subscriptionSourceInvoiceId: invoice.id,
        subscriptionSourceInterval: "four_weeks",
      })
      .returning();
    await service.module.subjectsToEcommerceModuleOrders.create({
      data: { subjectId: buyer.subjectId, ecommerceModuleOrderId: next.id },
    });
    await service.modules.ecommerce.ordersToProducts.createSelection({
      data: { orderId: next.id, productId: product.id, quantity: 1 },
    });
    const cancel = {
      operation: "cancelSubscriptionRenewal",
      orderId: order.id,
    };
    const walletPath = "/billing-module/accounts";
    const [before] = await responseData(await request(buyer, detailPath));
    expect(before).toMatchObject({
      id: order.id,
      purchaseDetails: { canCancelSubscriptionRenewal: true },
    });
    expect(await responseData(await request(stranger, detailPath))).toEqual([]);
    await responseData(await request(stranger, walletPath, cancel), 403);
    expect(
      await responseData(await request(buyer, walletPath, cancel)),
    ).toEqual({
      orderId: order.id,
    });
    await responseData(await request(buyer, walletPath, cancel));
    const [after] = await responseData(await request(buyer, detailPath));
    expect(after).toMatchObject({
      id: order.id,
      status: "requested_cancelation",
      subscriptionPeriodInvoiceId: invoice.id,
      subscriptionPeriodEndsAt: order.subscriptionPeriodEndsAt?.toISOString(),
      subscriptionRevokedAt: null,
    });
    expect(after.purchaseDetails.canCancelSubscriptionRenewal).toBeUndefined();
    expect(after.purchaseDetails.nextPeriod).toMatchObject({
      orderId: next.id,
      status: "canceled",
    });
    expect(after.purchaseDetails.nextPeriod.paymentUrl).toBeUndefined();
    const renew = () =>
      service.ecommerceModuleOrderRenewal({
        subjectId: buyer.subjectId,
        orderId: order.id,
      });
    await expect(renew()).resolves.toEqual({});
    await expect(renew()).resolves.toEqual({});
    const successors = await db
      .select()
      .from(Order)
      .where(eq(Order.subscriptionSourceOrderId, order.id));
    expect(successors).toMatchObject([
      { id: next.id, type: "history", status: "canceled" },
    ]);
    await expect(
      service.modules.billing.invoice.findById({ id: invoice.id }),
    ).resolves.toMatchObject({ status: "paid" });
    await expect(
      service.modules.billing.paymentIntent.findById({ id: intent.id }),
    ).resolves.toMatchObject({ status: "succeeded" });
  });
}, 30_000);

it("opens one private support thread for the buyer and seller of a paid order", async () => {
  const messageIds: string[] = [];
  await withRollback(async () => {
    const {
      buyer,
      seller,
      stranger,
      order,
      request,
      orderPath,
      detailPath,
      genericMessages,
      service,
    } = await fixture();
    service.modules.social.message.configureDelivery({
      created: async () => {},
      linked: async () => {},
    });
    const supportPath = `${orderPath}/${order.id}/support`;
    const [before] = await responseData(await request(buyer, detailPath));
    expect(before.customerDetails).toMatchObject({ canOpenOrderSupport: true });
    expect(before.customerDetails.discussion).toBeUndefined();
    const links = service.modules.social.chatsToEcommerceModuleOrders;
    const linkQuery = criteria({ ecommerceModuleOrderId: order.id });
    await expect(links.find(linkQuery)).resolves.toEqual([]);
    await responseData(await request(stranger, supportPath, {}), 403);
    await responseData(await request(seller, supportPath, {}), 403);
    const discussion = await responseData(
      await request(buyer, supportPath, {}),
    );
    expect(discussion).toEqual({
      chatId: expect.any(String),
      threadId: expect.any(String),
    });
    expect(await responseData(await request(buyer, supportPath, {}))).toEqual(
      discussion,
    );
    await expect(links.find(linkQuery)).resolves.toMatchObject([
      { chatId: discussion.chatId, variant: "support" },
    ]);
    const [after] = await responseData(await request(buyer, detailPath));
    expect(after.customerDetails.discussion).toEqual(discussion);
    const threads = `/social-module/chats/${discussion.chatId}/threads?threadId=${discussion.threadId}`;
    const messages = (profileId: string) =>
      `/social-module/profiles/${profileId}/chats/${discussion.chatId}/threads/${discussion.threadId}/messages`;
    for (const actor of [buyer, seller]) {
      expect(await responseData(await request(actor, threads))).toMatchObject([
        { id: discussion.threadId },
      ]);
      expect(
        await responseData(await request(actor, messages(actor.profileId))),
      ).toEqual([]);
      await expect(
        service.placedOrderSupport.assertCanSend({
          ...discussion,
          subjectId: actor.subjectId,
          profileId: actor.profileId,
        }),
      ).resolves.toBeUndefined();
    }
    async function send(actor: typeof buyer, description: string) {
      const form = new FormData();
      form.set("data", JSON.stringify({ description }));
      const message = await responseData(
        await request(actor, messages(actor.profileId), form),
      );
      const expected = {
        id: message.id,
        description,
        variant: PLACED_ORDER_SUPPORT_MESSAGE_VARIANT,
        authorProfileIds: [actor.profileId],
      };
      expect(message).toMatchObject(expected);
      messageIds.push(message.id);
      return expected;
    }
    const question = await send(buyer, "Question about the test order");
    const read = async (actor: typeof buyer) =>
      responseData(await request(actor, messages(actor.profileId)));
    expect(await read(seller)).toMatchObject([question]);
    const reply = await send(seller, "Reply from the test seller");
    expect(await read(buyer)).toEqual(
      expect.arrayContaining([
        expect.objectContaining(question),
        expect.objectContaining(reply),
      ]),
    );
    await responseData(await request(stranger, threads), 404);
    await responseData(
      await request(stranger, messages(stranger.profileId)),
      404,
    );
    expect(
      await responseData(
        await genericMessages.request(`${messagesRoute}/${question.id}`, {
          headers: { Authorization: `Bearer ${stranger.token}` },
        }),
        403,
      ),
    ).toBeUndefined();
    await expect(
      service.placedOrderSupport.assertCanSend({
        ...discussion,
        subjectId: buyer.subjectId,
        profileId: seller.profileId,
      }),
    ).rejects.toThrow("Order support is unavailable");
    const cancel = {
      operation: "cancelSubscriptionRenewal",
      orderId: order.id,
    };
    await responseData(
      await request(buyer, "/billing-module/accounts", cancel),
    );
    const [canceled] = await responseData(await request(buyer, detailPath));
    expect(canceled.customerDetails.discussion).toEqual(discussion);
    expect(await read(seller)).toEqual(
      expect.arrayContaining([
        expect.objectContaining(question),
        expect.objectContaining(reply),
      ]),
    );
  });
  for (const id of messageIds) {
    const rows = await getDrizzle({})
      .select({ id: Message.id })
      .from(Message)
      .where(eq(Message.id, id));
    expect(rows).toEqual([]);
  }
}, 30_000);
