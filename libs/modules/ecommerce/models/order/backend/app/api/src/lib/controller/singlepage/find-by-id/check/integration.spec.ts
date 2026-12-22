/**
 * BDD Suite: payment completion, recovery and subscription deadlines
 * Given an order awaiting payment
 * When a checker confirms payment, including retries and stale reads
 * Then a project can complete its work before payment is committed and delivery can resume safely.
 */
import { Hono } from "hono";
import { eq } from "drizzle-orm";
import {
  consistencyContext,
  createAppAssembly,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { Provider as KvProvider } from "@sps/providers-kv";
import { KV_PROVIDER } from "@sps/shared-utils";
import { Table as Invoice } from "@sps/billing/models/invoice/backend/repository/database";
import { Table as PaymentInvoice } from "@sps/billing/relations/payment-intents-to-invoices/backend/repository/database";
import { Table as Order } from "@sps/ecommerce/models/order/backend/repository/database";
import { Table as Payment } from "@sps/billing/models/payment-intent/backend/repository/database";
import { Table as Link } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/backend/repository/database";
import { createService } from "../../../../bootstrap";
import { Handler, type IPaymentSucceededProps } from "./index";

jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  RBAC_SECRET_KEY: "test-key",
}));

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
});

const now = new Date("2026-07-22T10:00:00Z");
const before = (ms: number) => new Date(now.getTime() - ms);
const week = 7 * 24 * 60 * 60 * 1000;

interface ICase {
  order?: typeof Order.$inferInsert;
  payment?: typeof Payment.$inferInsert;
  unlinked?: boolean;
  renewal?: boolean;
}

async function fixture({
  order: details,
  payment: intent,
  unlinked,
  renewal,
}: ICase) {
  const tx = consistencyContext.getStore()!.database!;
  const [order] = await tx
    .insert(Order)
    .values({ status: "paying", type: "history", updatedAt: now, ...details })
    .returning();
  const [payment] = await tx
    .insert(Payment)
    .values({ status: "succeeded", updatedAt: now, ...intent })
    .returning();
  if (renewal) {
    const [invoice] = await tx
      .insert(Invoice)
      .values({ status: "open" })
      .returning();
    await tx
      .insert(PaymentInvoice)
      .values({ invoiceId: invoice.id, paymentIntentId: payment.id });
  }
  if (!unlinked)
    await tx
      .insert(Link)
      .values({ orderId: order.id, billingModulePaymentIntentId: payment.id });
  const service = createService(createAppAssembly());
  const read = () => service.findById({ id: order.id });
  const project: { id: string; status?: string }[] = [];
  const deliveries: { id: string; status?: string }[] = [];
  const receipts: string[] = [];
  let available = true;
  class Project extends Handler {
    protected override async onPaymentSucceeded({
      order: purchase,
    }: IPaymentSucceededProps) {
      if (!available) throw new Error("Project unavailable");
      project.push({ id: purchase.id, status: (await read())?.status });
    }
  }

  // Record delivery at the product and receipt boundaries without generating or sending documents.
  const effects = service.paymentEffects;
  jest.spyOn(effects, "enqueueReceipt").mockResolvedValue(undefined);
  jest.spyOn(effects, "recoverReceipt").mockImplementation(async (id) => {
    receipts.push(id);
  });
  jest.spyOn(service, "paymentEffects", "get").mockReturnValue(effects);
  jest.spyOn(service, "deliverConfirmedWork").mockImplementation(async (id) => {
    deliveries.push({ id, status: (await read())?.status });
  });

  const app = new Hono();
  app.post("/project/:uuid", (c, next) =>
    new Project(service).execute(c, next),
  );
  app.post("/default/:uuid", (c, next) =>
    new Handler(service).execute(c, next),
  );
  async function check(path = "project", status = 200) {
    const response = await app.request(`/${path}/${order.id}`, {
      method: "POST",
    });
    expect(response.status).toBe(status);
    if (status === 200)
      expect(await response.json()).toEqual({ data: { ok: true } });
  }
  async function completeElsewhere() {
    await tx
      .update(Order)
      .set({ status: "paid" })
      .where(eq(Order.id, order.id));
  }
  return {
    id: order.id,
    read,
    check,
    project,
    deliveries,
    receipts,
    completeElsewhere,
    readPayment: () => service.paymentIntent.findById({ id: payment.id }),
    projectAvailable(value: boolean) {
      available = value;
    },
    readStaleOrderOnce() {
      jest.spyOn(service, "findById").mockResolvedValueOnce(order);
    },
  };
}

async function withOrderCheck(
  run: (f: Awaited<ReturnType<typeof fixture>>) => Promise<void>,
  options: ICase = {},
) {
  const rollback = new Error("Rollback payment fixtures");
  try {
    await withConsistencyTransaction(getDrizzle({}), async () => {
      // Keep database I/O and timeouts live while controlling the business clock.
      jest.useFakeTimers({
        now,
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
      await run(await fixture(options));
      throw rollback;
    });
  } catch (error) {
    if (error !== rollback) throw error;
  } finally {
    jest.useRealTimers();
    jest.restoreAllMocks();
  }
}

describe("Payment confirmation and project extensions", () => {
  it("completes project work before persisting payment and then delivers the paid order", () =>
    withOrderCheck(async ({ id, check, read, project, deliveries, receipts }) => {
      await check();
      expect(project).toEqual([{ id, status: "paying" }]);
      await expect(read()).resolves.toMatchObject({ id, status: "paid" });
      expect(deliveries).toEqual([{ id, status: "paid" }]);
      expect(receipts).toEqual([id]);
    }));

  it("resumes receipt and delivery without repeating a previously confirmed project purchase", () =>
    withOrderCheck(
      async ({
        id,
        check,
        completeElsewhere,
        project,
        deliveries,
        receipts,
      }) => {
        await completeElsewhere();
        await check();
        expect(project).toEqual([]);
        expect(receipts).toEqual([id]);
        expect(deliveries).toEqual([{ id, status: "paid" }]);
      },
    ));

  it("still delivers when a different request won the payment transition", () =>
    withOrderCheck(
      async ({
        id,
        check,
        completeElsewhere,
        readStaleOrderOnce,
        project,
        deliveries,
      }) => {
        await completeElsewhere();
        readStaleOrderOnce();
        await check();
        expect(project).toEqual([]);
        expect(deliveries).toEqual([{ id, status: "paid" }]);
      },
    ));

  it("keeps a failed project completion retryable without premature delivery", () =>
    withOrderCheck(
      async ({
        id,
        check,
        read,
        projectAvailable,
        project,
        deliveries,
        receipts,
      }) => {
        projectAvailable(false);
        await check("project", 500);
        await expect(read()).resolves.toMatchObject({ id, status: "paying" });
        expect([project, deliveries, receipts]).toEqual([[], [], []]);
        projectAvailable(true);
        await check();
        await expect(read()).resolves.toMatchObject({ id, status: "paid" });
        expect(project).toEqual([{ id, status: "paying" }]);
        expect(deliveries).toEqual([{ id, status: "paid" }]);
        expect(receipts).toEqual([id]);
      },
    ));

  it("completes the default framework checkout without project effects", () =>
    withOrderCheck(async ({ id, check, read, deliveries }) => {
      await check("default");
      await expect(read()).resolves.toMatchObject({ id, status: "paid" });
      expect(deliveries).toEqual([{ id, status: "paid" }]);
    }));

  it("leaves a pending payment untouched without granting the project purchase", () =>
    withOrderCheck(
      async ({ id, check, read, project, deliveries, receipts }) => {
        await check();
        await expect(read()).resolves.toMatchObject({ id, status: "paying" });
        expect([project, deliveries, receipts]).toEqual([[], [], []]);
      },
      { payment: { status: "requires_payment_method" } },
    ));
});

describe("Recovery of incomplete checkouts", () => {
  const pending = { status: "requires_payment_method" };
  const grace = 5 * 60 * 1000;
  it("keeps a fresh paying order and an unrelated intent untouched during initialization", () =>
    withOrderCheck(
      async ({ check, read, readPayment }) => {
        await check();
        await expect(read()).resolves.toMatchObject({ status: "paying" });
        await expect(readPayment()).resolves.toMatchObject(pending);
      },
      {
        order: { updatedAt: before(grace - 1) },
        payment: pending,
        unlinked: true,
      },
    ));

  it("cancels a stale checkout and fails its uninitialized payment without an invoice", () =>
    withOrderCheck(
      async ({ check, read, readPayment }) => {
        await check();
        await expect(read()).resolves.toMatchObject({ status: "canceling" });
        await expect(readPayment()).resolves.toMatchObject({
          status: "failed",
        });
      },
      {
        order: { updatedAt: before(grace + 1) },
        payment: { ...pending, updatedAt: before(grace + 1) },
      },
    ));

  it("keeps a stale order paying while the provider outcome is unknown", () =>
    withOrderCheck(
      async ({ check, read, readPayment }) => {
        await check();
        await expect(read()).resolves.toMatchObject({ status: "paying" });
        await expect(readPayment()).resolves.toMatchObject({
          ...pending,
          checkoutDispatchState: "dispatching",
        });
      },
      {
        order: { updatedAt: before(week + 1) },
        payment: {
          ...pending,
          checkoutDispatchState: "dispatching",
          updatedAt: before(week + 1),
        },
      },
    ));

  it("accepts a confirmed payment even after the seven-day timeout", () =>
    withOrderCheck(
      async ({ check, read, readPayment, id, deliveries }) => {
        await check();
        await expect(read()).resolves.toMatchObject({ status: "paid" });
        await expect(readPayment()).resolves.toMatchObject({
          status: "succeeded",
        });
        expect(deliveries).toEqual([{ id, status: "paid" }]);
      },
      { order: { updatedAt: before(week + 1) } },
    ));
});

describe("Existing subscription periods", () => {
  const period = {
    status: "delivering",
    subscriptionPeriodInvoiceId: "00000000-0000-4000-8000-000000000001",
    subscriptionPeriodStartsAt: before(week),
    subscriptionPeriodEndsAt: now,
  };
  it("finishes an elapsed period despite a more recent unrelated change", () =>
    withOrderCheck(
      async ({ check, read }) => {
        await check();
        await expect(read()).resolves.toMatchObject({ status: "delivered" });
      },
      {
        order: {
          ...period,
          updatedAt: before(1),
          subscriptionPeriodEndsAt: before(2),
        },
        unlinked: true,
      },
    ));

  it("expires exactly at the agreed deadline even with an open, unpaid renewal", () =>
    withOrderCheck(
      async ({ check, read, readPayment }) => {
        await check();
        await expect(read()).resolves.toMatchObject({
          status: "delivered",
          subscriptionPeriodInvoiceId: period.subscriptionPeriodInvoiceId,
        });
        await expect(readPayment()).resolves.toMatchObject({
          status: "requires_payment_method",
        });
      },
      {
        order: period,
        payment: { status: "requires_payment_method" },
        renewal: true,
      },
    ));

  it("keeps a requested cancellation active until the original deadline", () =>
    withOrderCheck(
      async ({ check, read }) => {
        jest.setSystemTime(before(1));
        await check();
        await expect(read()).resolves.toMatchObject({
          status: "requested_cancelation",
        });
        jest.setSystemTime(now);
        await check();
        await expect(read()).resolves.toMatchObject({ status: "canceling" });
      },
      { order: { ...period, status: "requested_cancelation" }, unlinked: true },
    ));

  it("keeps a legacy subscription active until its actual deadline is established", () =>
    withOrderCheck(
      async ({ check, read }) => {
        await check();
        await expect(read()).resolves.toMatchObject({
          status: "delivering",
          subscriptionPeriodEndsAt: null,
        });
      },
      {
        order: {
          status: "delivering",
          updatedAt: new Date("2020-01-01T00:00:00Z"),
          subscriptionPeriodInvoiceId: period.subscriptionPeriodInvoiceId,
        },
        unlinked: true,
      },
    ));
});
