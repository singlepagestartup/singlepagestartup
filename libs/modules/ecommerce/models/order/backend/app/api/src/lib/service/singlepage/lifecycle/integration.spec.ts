/**
 * BDD Suite: order lifecycle writes
 * Given a stored order, a pending payment or an existing subscription
 * When a checker advances the lifecycle, including retries with stale data
 * Then the next period, payment recovery and receipt agree with the committed order.
 */
import { randomUUID } from "node:crypto";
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
import { Table as Order } from "@sps/ecommerce/models/order/backend/repository/database";
import { createService } from "../../../bootstrap";
import { Service } from "./index";

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
});

const orders = createService(createAppAssembly());
const lifecycle = new Service(orders.repository);

async function transaction(run: () => Promise<void>) {
  const rollback = new Error("Rollback order fixtures");
  try {
    await withConsistencyTransaction(getDrizzle({}), async () => {
      await run();
      throw rollback;
    });
  } catch (error) {
    if (error !== rollback) throw error;
  }
}

async function history(details: typeof Order.$inferInsert = {}) {
  const tx = consistencyContext.getStore()!.database!;
  const [before] = await tx
    .insert(Order)
    .values({ type: "history", status: "paying", ...details })
    .returning();
  return before;
}

it("enqueues one receipt for the paid order even when the update repeats", () =>
  transaction(async () => {
    const { id } = await history();
    const channel = orders.modules.broadcast.channel;
    const update = () => orders.update({ id, data: { status: "paid" } });
    await update();
    const [receipts] = await channel.find({
      params: {
        filters: {
          and: [
            {
              column: "slug",
              method: "eq",
              value: "ecommerce-order-payment-effects",
            },
          ],
        },
      },
    });
    const read = () => channel.queue.states(receipts.id, [`receipt:${id}`]);
    const queued = await read();
    expect(queued).toHaveLength(1);
    expect(JSON.parse(queued[0].payload)).toEqual({
      kind: "receipt",
      orderId: id,
    });
    await update();
    expect(await read()).toEqual(queued);
    await expect(orders.findById({ id })).resolves.toMatchObject({
      status: "paid",
    });
  }));

it("saves the full next period and rejects a second replacement based on the old invoice", () =>
  transaction(async () => {
    const before = await history({
      status: "delivering",
      subscriptionPeriodInvoiceId: randomUUID(),
    });
    const { id } = before;
    const accepted = {
      id,
      before,
      startsAt: new Date("2026-10-21T00:00:00Z"),
      endsAt: new Date("2026-10-22T00:00:00Z"),
      invoiceId: randomUUID(),
      status: "delivering",
    };
    await lifecycle.writeSubscriptionPeriod(accepted);
    await expect(
      lifecycle.writeSubscriptionPeriod({
        ...accepted,
        invoiceId: randomUUID(),
      }),
    ).resolves.toBeUndefined();
    await expect(orders.findById({ id })).resolves.toMatchObject({
      status: accepted.status,
      subscriptionPeriodStartsAt: accepted.startsAt,
      subscriptionPeriodEndsAt: accepted.endsAt,
      subscriptionPeriodInvoiceId: accepted.invoiceId,
    });
  }));

it("permits recovery only for unfulfilled payments and clears the marker on success", () =>
  transaction(async () => {
    const before = await history();
    const canceled = await lifecycle.writePaymentStatus({
      before,
      status: "canceling",
    });
    expect(canceled).toMatchObject({
      status: "canceling",
      type: "history",
      paymentFailureCanceledAt: expect.any(Date),
    });
    await expect(
      lifecycle.writePaymentStatus({
        before: { ...canceled, paymentFailureCanceledAt: null },
        status: "paid",
      }),
    ).resolves.toBeUndefined();
    await expect(orders.findById({ id: before.id })).resolves.toEqual(canceled);
    await lifecycle.writePaymentStatus({ before: canceled, status: "paid" });
    await expect(orders.findById({ id: before.id })).resolves.toMatchObject({
      status: "paid",
      paymentFailureCanceledAt: null,
    });
    const revoked = await history({ subscriptionRevokedAt: new Date() });
    await lifecycle.writePaymentStatus({
      before: revoked,
      status: "canceling",
    });
    await expect(orders.findById({ id: revoked.id })).resolves.toMatchObject({
      status: "canceling",
      paymentFailureCanceledAt: null,
    });
  }));

it("creates a next-period cart only in the owner's transaction", async () => {
  const source = {
    sourceOrderId: randomUUID(),
    sourceInvoiceId: randomUUID(),
    interval: "month",
  };
  expect(() => lifecycle.createNextPeriodCart(source)).toThrow(
    "owner transaction",
  );
  const carts = () =>
    getDrizzle({})
      .select({ id: Order.id })
      .from(Order)
      .where(eq(Order.subscriptionSourceOrderId, source.sourceOrderId));
  expect(await carts()).toEqual([]);
  await transaction(async () => {
    const cart = await lifecycle.createNextPeriodCart(source);
    await expect(orders.findById({ id: cart.id })).resolves.toMatchObject({
      type: "cart",
      status: "new",
      subscriptionSourceOrderId: source.sourceOrderId,
      subscriptionSourceInvoiceId: source.sourceInvoiceId,
      subscriptionSourceInterval: "month",
    });
  });
  expect(await carts()).toEqual([]);
});
