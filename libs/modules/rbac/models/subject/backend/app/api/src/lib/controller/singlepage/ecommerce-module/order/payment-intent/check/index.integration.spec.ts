/**
 * BDD Suite: recovery of uninitialized and unconfirmed payments.
 * Given an intent with or without a CloudPayments invoice
 * When a check competes with provider confirmation or needs a retry
 * Then the handler and independent ledger readers agree on the outcome.
 */
import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { Hono } from "hono";
import { createAppAssembly } from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { Table as Invoice } from "@sps/billing/models/invoice/backend/repository/database";
import { Table as Intent } from "@sps/billing/models/payment-intent/backend/repository/database";
import { Table as Payment } from "@sps/billing/models/transaction/backend/repository/database";
import { Table as Links } from "@sps/billing/relations/invoices-to-transactions/backend/repository/database";
import { createService } from "@sps/billing/models/payment-intent/backend/app/api/src/lib/bootstrap";
import { Service as CheckPayment } from "../../../../../../service/singlepage/ecommerce/order/payment-check";
import { Handler } from "./index";

jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  CLOUDPAYMENTS_API_SECRET: "test-secret",
  CLOUDPAYMENTS_PUBLIC_ID: "test-public",
  RBAC_SECRET_KEY: "test-rbac-secret",
}));

const checkedAt = new Date("2026-07-30T10:00:00Z");
const createdAt = new Date("2026-07-29T09:00:00Z");
const removals: (() => Promise<unknown>)[] = [];
beforeEach(() => {
  jest.useFakeTimers({
    now: checkedAt,
    doNotFake: [
      "clearImmediate",
      "clearInterval",
      "clearTimeout",
      "hrtime",
      "nextTick",
      "performance",
      "queueMicrotask",
      "setImmediate",
      "setInterval",
      "setTimeout",
    ],
  });
});
afterEach(async () => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  for (const remove of removals.splice(0).reverse()) await remove();
});
afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
});

async function pending(
  updatedAt: Date,
  status: "processing" | "requires_payment_method",
) {
  const db = getDrizzle({});
  const [intent] = await db
    .insert(Intent)
    .values({
      amount: 125,
      status,
      createdAt: updatedAt,
      updatedAt,
    })
    .returning();
  removals.push(() => db.delete(Intent).where(eq(Intent.id, intent.id)));
  const service = createService(createAppAssembly());
  const reader = createService(createAppAssembly());
  const handler = new Handler(
    new CheckPayment(service, {
      check: async () => {
        throw new Error("Unexpected Stripe checkout");
      },
    }),
  );
  const app = new Hono().post("/:uuid", (ctx) =>
    handler.execute(ctx, undefined),
  );
  const request = () =>
    app.request("/" + intent.id, {
      method: "POST",
      body: new URLSearchParams({ data: "{}" }),
    });
  const check = async () => {
    const response = await request();
    expect(response.status).toBe(200);
    return response.json();
  };
  return { intent, reader, request, check, db };
}

it.each([
  [5 * 60 * 1000 - 1, "requires_payment_method"],
  [5 * 60 * 1000 + 1, "failed"],
] as const)(
  "returns and persists %s ms old orphaned attempts as %s",
  async (age, status) => {
    const { check, reader, intent } = await pending(
      new Date(checkedAt.getTime() - age),
      "requires_payment_method",
    );
    await expect(check()).resolves.toMatchObject({
      data: { id: intent.id, status },
    });
    await expect(reader.findById({ id: intent.id })).resolves.toMatchObject({
      status,
    });
  },
);

async function fixture(date = createdAt) {
  const base = await pending(date, "processing");
  const { reader, intent, db } = base;
  const [currency] = await reader.module.currency.find({
    params: {
      filters: { and: [{ column: "slug", method: "eq", value: "rub" }] },
    },
  });
  await reader.module.paymentIntentsToCurrencies.create({
    data: { paymentIntentId: intent.id, currencyId: currency.id },
  });
  const [invoice] = await db
    .insert(Invoice)
    .values({
      status: "open",
      amount: 125,
      provider: "cloudpayments",
      providerId: randomUUID(),
      createdAt: date,
    })
    .returning();
  const links = () =>
    db.select().from(Links).where(eq(Links.invoiceId, invoice.id));
  removals.push(async () => {
    const ids = (await links()).map((row) => row.transactionId);
    if (ids.length) await db.delete(Payment).where(inArray(Payment.id, ids));
    await db.delete(Invoice).where(eq(Invoice.id, invoice.id));
  });
  await reader.module.paymentIntentsToInvoices.create({
    data: { paymentIntentId: intent.id, invoiceId: invoice.id },
  });
  const completed = {
    Status: "Completed",
    Amount: 125,
    JsonData: JSON.stringify({ invoiceId: invoice.id }),
    TransactionId: randomUUID(),
    Currency: "RUB",
    Type: 0,
    Refunded: false,
  };
  const provider = jest
    .spyOn(globalThis, "fetch")
    .mockRejectedValue(new Error("Unexpected provider request"));
  const verify = async (intentStatus: string, invoiceStatus: string) => {
    await expect(reader.findById({ id: intent.id })).resolves.toMatchObject({
      status: intentStatus,
    });
    await expect(
      reader.module.invoice.findById({ id: invoice.id }),
    ).resolves.toMatchObject({ status: invoiceStatus });
    const payments = await links();
    if (invoiceStatus !== "paid") {
      expect(payments).toEqual([]);
      return;
    }
    expect(payments).toHaveLength(1);
    const payment = await reader.module.transaction.findByIdReceipt({
      id: payments[0].transactionId,
    });
    expect(payment).toMatchObject({
      kind: "payment",
      state: "posted",
      currencyId: currency.id,
      provider: "cloudpayments",
      providerConfirmation: completed.TransactionId,
    });
    expect(Number(payment?.amount)).toBe(125);
  };
  return { ...base, invoice, provider, completed, verify };
}

it("retains a confirmed payment older than 24 hours and posts it once across retries", async () => {
  const { check, provider, completed, verify, intent } = await fixture();
  provider.mockResolvedValueOnce(
    Response.json({ Success: true, Model: [completed] }),
  );
  for (let attempt = 0; attempt < 2; attempt++) {
    await expect(check()).resolves.toMatchObject({
      data: { id: intent.id, status: "succeeded" },
    });
    await verify("succeeded", "paid");
  }
  expect(provider).toHaveBeenCalledTimes(1);
});

it.each([
  [createdAt, "failed", "failed"],
  [checkedAt, "processing", "open"],
] as const)(
  "applies the 24-hour limit to an unpaid invoice created at %s",
  async (date, status, invoiceStatus) => {
    const { check, provider, verify } = await fixture(date);
    provider.mockResolvedValueOnce(Response.json({ Success: true, Model: [] }));
    await expect(check()).resolves.toMatchObject({ data: { status } });
    expect(provider).toHaveBeenCalledTimes(1);
    await verify(status, invoiceStatus);
  },
);

it("includes payments completed the next UTC day and follows the next page", async () => {
  const { check, provider, completed, verify } = await fixture();
  const unrelated = { ...completed, JsonData: '{"invoiceId":"unrelated"}' };
  provider
    .mockResolvedValueOnce(
      Response.json({ Success: true, Model: Array(100).fill(unrelated) }),
    )
    .mockResolvedValueOnce(
      Response.json({ Success: true, Model: [completed] }),
    );
  await expect(check()).resolves.toMatchObject({
    data: { status: "succeeded" },
  });
  await verify("succeeded", "paid");
  const requests = provider.mock.calls.map(([url, options]) => ({
    url,
    ...JSON.parse(String(options?.body)),
  }));
  expect(requests).toEqual(
    [1, 2].map((page) =>
      expect.objectContaining({
        url: "https://api.cloudpayments.ru/v2/payments/list",
        PageNumber: page,
        CreatedDateGte: createdAt.toISOString(),
        CreatedDateLte: checkedAt.toISOString(),
      }),
    ),
  );
});

it("ignores declined, refunded, non-payment and unrelated transactions", async () => {
  const { provider, check, completed, verify } = await fixture();
  provider.mockResolvedValueOnce(
    Response.json({
      Success: true,
      Model: [
        { ...completed, Status: "Declined" },
        { ...completed, Type: 1 },
        { ...completed, Refunded: true },
        { ...completed, JsonData: '{"invoiceId":"another-invoice"}' },
      ],
    }),
  );
  await expect(check()).resolves.toMatchObject({ data: { status: "failed" } });
  await verify("failed", "failed");
});

it.each([
  [503, { Success: false }],
  [200, { Success: false, Model: [] }],
  [200, { Success: true }],
] as const)(
  "can retry an inconclusive CloudPayments response (%s, %j)",
  async (status, body) => {
    const { request, provider, check, completed, verify } = await fixture();
    provider
      .mockResolvedValueOnce(Response.json(body, { status }))
      .mockResolvedValueOnce(
        Response.json({ Success: true, Model: [completed] }),
      );
    const response = await request();
    expect(response.ok).toBe(false);
    await expect(response.text()).resolves.toContain("CloudPayments");
    await verify("processing", "open");
    await expect(check()).resolves.toMatchObject({
      data: { status: "succeeded" },
    });
    await verify("succeeded", "paid");
  },
);

it("preserves the payment another service commits while the provider lookup is in flight", async () => {
  const { reader, invoice, provider, check, completed, verify } =
    await fixture();
  provider.mockImplementationOnce(async () => {
    await reader.settlePayment({
      invoiceId: invoice.id,
      provider: "cloudpayments",
      providerId: invoice.providerId!,
      amount: 125,
      confirmation: { paymentId: completed.TransactionId, currency: "RUB" },
    });
    return Response.json({ Success: true, Model: [] });
  });
  await expect(check()).resolves.toMatchObject({
    data: { status: "succeeded" },
  });
  await verify("succeeded", "paid");
});
