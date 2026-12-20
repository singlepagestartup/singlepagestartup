/**
 * BDD Suite: Checkout and cart edits across API instances
 * Given two processes sharing the buyer’s cart
 * When a purchase or cart change reaches both instances
 * Then the customer sees one purchase and one consistent cart.
 */
import { randomUUID } from "node:crypto";
import { eq, inArray, like, or, sql } from "drizzle-orm";
import qs from "qs";
import {
  getDrizzle,
  getPostgresClient,
} from "@sps/shared-backend-database-config";
import { Table as Invoice } from "@sps/billing/models/invoice/backend/repository/database";
import { Table as PaymentIntent } from "@sps/billing/models/payment-intent/backend/repository/database";
import { Table as Transaction } from "@sps/billing/models/transaction/backend/repository/database";
import { Table as InvoiceTransaction } from "@sps/billing/relations/invoices-to-transactions/backend/repository/database";
import { Table as IntentInvoice } from "@sps/billing/relations/payment-intents-to-invoices/backend/repository/database";
import { Table as Message } from "@sps/broadcast/models/message/backend/repository/database";
import { Table as ChannelMessage } from "@sps/broadcast/relations/channels-to-messages/backend/repository/database";
import { Table as Order } from "@sps/ecommerce/models/order/backend/repository/database";
import { Table as OrderFile } from "@sps/ecommerce/relations/orders-to-file-storage-module-files/backend/repository/database";
import { Table as OrderIntent } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/backend/repository/database";
import { Table as Action } from "@sps/rbac/models/action/backend/repository/database";
import { Table as SubjectAction } from "@sps/rbac/relations/subjects-to-actions/backend/repository/database";
import { Table as SubjectOrder } from "@sps/rbac/relations/subjects-to-ecommerce-module-orders/backend/repository/database";
import { Table as Notification } from "@sps/notification/models/notification/backend/repository/database";
import { getCartStateFromDb } from "../issue-152/test-utils/db";
import {
  createCartScenarioFixtures,
  type TCartScenarioFixtures,
} from "../issue-152/test-utils/fixtures";
import { anonymousSubject, apiPair, ok, request } from "./api";

interface ICheckoutResult {
  data: {
    billingModule: {
      invoices: { id: string; amount: number; status: string }[];
    };
  };
}

const [primary, secondary] = apiPair();
let subject: Awaited<ReturnType<typeof anonymousSubject>> | undefined;
let fixture: TCartScenarioFixtures | undefined;

function cartPath() {
  return `/api/rbac/subjects/${subject?.id}/ecommerce-module/orders`;
}

async function orderIds(subjectId: string) {
  const rows = await getDrizzle({})
    .select({ id: SubjectOrder.ecommerceModuleOrderId })
    .from(SubjectOrder)
    .where(eq(SubjectOrder.subjectId, subjectId));
  return rows.map(({ id }) => id);
}

async function cleanupOrders(subjectId: string) {
  const ids = await orderIds(subjectId);
  const database = getDrizzle({});
  const actions = database
    .select({ id: SubjectAction.actionId })
    .from(SubjectAction)
    .where(eq(SubjectAction.subjectId, subjectId));
  await database.delete(Action).where(inArray(Action.id, actions));
  if (!ids.length) {
    return;
  }
  const files = await database
    .select()
    .from(OrderFile)
    .where(inArray(OrderFile.orderId, ids));
  const intents = await database
    .select({ id: OrderIntent.billingModulePaymentIntentId })
    .from(OrderIntent)
    .where(inArray(OrderIntent.orderId, ids));
  const intentIds = intents.map(({ id }) => id);
  const invoices = intentIds.length
    ? await database
        .select({ id: IntentInvoice.invoiceId })
        .from(IntentInvoice)
        .where(inArray(IntentInvoice.paymentIntentId, intentIds))
    : [];
  const invoiceIds = invoices.map(({ id }) => id);
  const transactions = invoiceIds.length
    ? await database
        .select({ id: InvoiceTransaction.transactionId })
        .from(InvoiceTransaction)
        .where(inArray(InvoiceTransaction.invoiceId, invoiceIds))
    : [];
  await database.transaction(async (tx) => {
    const notifications = await tx
      .select({ id: Notification.id })
      .from(Notification)
      .where(
        inArray(
          sql<string>`${Notification.data}->'ecommerce'->'order'->>'id'`,
          ids,
        ),
      );
    const notificationIds = notifications.map(({ id }) => id);
    if (notificationIds.length) {
      const deliveryJobs = tx
        .select({ id: ChannelMessage.messageId })
        .from(ChannelMessage)
        .where(inArray(ChannelMessage.deliveryKey, notificationIds));
      await tx.delete(Message).where(inArray(Message.id, deliveryJobs));
      await tx
        .delete(Notification)
        .where(inArray(Notification.id, notificationIds));
    }
    // Cleanup is scoped to the disposable subject. The normal route preserves recorded purchases.
    await tx
      .delete(Message)
      .where(or(...ids.map((id) => like(Message.payload, `%${id}%`))));
    await tx.delete(Order).where(inArray(Order.id, ids));
    if (intentIds.length) {
      await tx
        .delete(PaymentIntent)
        .where(inArray(PaymentIntent.id, intentIds));
    }
    if (invoiceIds.length) {
      await tx.delete(Invoice).where(inArray(Invoice.id, invoiceIds));
    }
    if (transactions.length) {
      await tx.delete(Transaction).where(
        inArray(
          Transaction.id,
          transactions.map(({ id }) => id),
        ),
      );
    }
  });
  for (const file of files) {
    if (file.variant === "receipt-private") {
      await ok(primary, {
        method: "DELETE",
        path: `/api/file-storage/files/${file.fileStorageModuleFileId}`,
        operator: true,
      });
    }
  }
}

beforeEach(async () => {
  subject = await anonymousSubject(primary);
  fixture = await createCartScenarioFixtures();
});

afterEach(async () => {
  const failures: unknown[] = [];
  if (subject) {
    try {
      await cleanupOrders(subject.id);
    } catch (error) {
      failures.push(error);
    }
    try {
      await ok(primary, {
        method: "DELETE",
        path: `/api/rbac/subjects/${subject.id}`,
        operator: true,
      });
    } catch (error) {
      failures.push(error);
    }
  }
  await fixture?.cleanup();
  subject = undefined;
  fixture = undefined;
  if (failures.length) {
    throw new AggregateError(
      failures,
      "Issue 213 checkout fixture cleanup failed",
    );
  }
});

afterAll(async () => {
  await getPostgresClient().end();
});

it("returns one settled invoice and one order for the same free purchase across two API processes", async () => {
  const buyer = subject!;
  const product = fixture!;
  await ok(primary, {
    method: "PATCH",
    path: `/api/ecommerce/attributes/${product.attributeId}`,
    operator: true,
    data: { number: "0" },
  });
  const filters = {
    and: [{ column: "productId", method: "eq", value: product.productId }],
  };
  const {
    data: [offer],
  } = await ok<{ data: { id: string }[] }>(primary, {
    path: `/api/ecommerce/stores-to-products?${qs.stringify({ filters })}`,
    operator: true,
  });
  const selection = { quantity: 1, currencyId: product.currencyId };
  const quotes = await Promise.all(
    [primary, secondary].map((host) =>
      ok<{ data: { amount: number | string | null; version: string } }>(host, {
        method: "POST",
        path: `/api/ecommerce/stores-to-products/${offer.id}/quote`,
        json: selection,
        operator: true,
      }),
    ),
  );
  for (const quote of quotes) {
    expect(quote.data.amount).not.toBeNull();
    expect(Number(quote.data.amount)).toBe(0);
  }
  expect(quotes[0].data.version).toBe(quotes[1].data.version);
  const path = `/api/rbac/subjects/${buyer.id}/ecommerce-module/products/${product.productId}/checkout`;
  const data = {
    offerId: offer.id,
    storeId: product.storeId,
    billingModuleCurrencyId: product.currencyId,
    quantity: 1,
    expectedQuoteVersion: quotes[0].data.version,
    // The local free checkout settles without calling an external provider.
    provider: "stripe",
    email: `${randomUUID()}@example.invalid`,
    requestId: randomUUID(),
  };
  const start = { method: "POST" as const, path, jwt: buyer.jwt, data };
  const attempts = await Promise.all(
    [primary, secondary].map((host) => request<ICheckoutResult>(host, start)),
  );
  expect(attempts.map(({ status }) => status)).toContain(200);
  for (const attempt of attempts) {
    expect([200, 409]).toContain(attempt.status);
  }
  const accepted = attempts.find(({ status }) => status === 200)!.body.data
    .billingModule.invoices;
  expect(accepted).toEqual([
    expect.objectContaining({ status: "paid", amount: 0 }),
  ]);
  const ids = await orderIds(buyer.id);
  expect(ids).toHaveLength(1);
  const actions = await getDrizzle({})
    .select({
      orderId: sql<string>`${Action.payload}->>'ecommerceModuleOrderId'`,
    })
    .from(SubjectAction)
    .innerJoin(Action, eq(SubjectAction.actionId, Action.id))
    .where(eq(SubjectAction.subjectId, buyer.id));
  expect(actions).toEqual([{ orderId: ids[0] }]);
  for (const host of [primary, secondary]) {
    const replay = await ok<ICheckoutResult>(host, start);
    expect(replay.data.billingModule.invoices.map(({ id }) => id)).toEqual([
      accepted[0].id,
    ]);
  }
  const changed = await request(secondary, {
    ...start,
    data: { ...data, quantity: 2 },
  });
  expect(changed.status).toBe(409);
  expect(await orderIds(buyer.id)).toEqual(ids);
});

it("adds a product once across two processes and keeps the cart deleted after a competing update", async () => {
  const buyer = subject!;
  const product = fixture!;
  const path = cartPath();
  const add = (host: URL) => request(host, {
    method: "POST",
    path,
    jwt: buyer.jwt,
    data: {
      quantity: 2,
      storeId: product.storeId,
      productId: product.productId,
      billingModule: { currency: { id: product.currencyId } },
    },
  });
  const attempts = await Promise.all([add(primary), add(secondary)]);
  expect(attempts.filter(({ status }) => status >= 200 && status < 300)).toHaveLength(1);
  expect(attempts.filter(({ status }) => status === 409)).toHaveLength(1);
  const state = await getCartStateFromDb({
    subjectId: buyer.id,
    productId: product.productId,
  });
  expect(state.cartOrders).toHaveLength(1);
  expect(state.ordersToProducts).toHaveLength(1);
  const orderId = state.cartOrders[0].id;
  const lineId = state.ordersToProducts[0].id;
  const quantity = (host: URL) =>
    ok<{ data: number }>(host, { path: `${path}/quantity`, jwt: buyer.jwt });
  expect((await quantity(secondary)).data).toBe(2);
  const update = (next: number) => ({
    method: "PATCH" as const,
    path: `${path}/${orderId}`,
    jwt: buyer.jwt,
    data: { ordersToProducts: [{ id: lineId, quantity: next }] },
  });
  await ok(primary, update(3));
  expect((await quantity(secondary)).data).toBe(3);
  const [competing, removed] = await Promise.all([
    request(primary, update(4)),
    request(secondary, {
      method: "DELETE",
      path: `${path}/${orderId}`,
      jwt: buyer.jwt,
    }),
  ]);
  expect([200, 403, 404, 409]).toContain(competing.status);
  expect(removed.status).toBe(200);
  for (const host of [primary, secondary]) {
    expect((await quantity(host)).data).toBe(0);
  }
  expect(await orderIds(buyer.id)).toEqual([]);
});
