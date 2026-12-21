/**
 * BDD Scenario: a daily subscription confirmed on two API instances.
 * Given a shopper has an open invoice for today and the renewal price changes.
 * When two API processes confirm each invoice and the provider retries.
 * Then the shopper pays each price once and the second day starts when the first ends.
 */
import Decimal from "decimal.js";
import { factory } from "@sps/shared-frontend-server-api";
import { route as billingInvoicesToTransactions } from "@sps/billing/relations/invoices-to-transactions/sdk/model";
import { route as billingTransactionsToCurrencies } from "@sps/billing/relations/transactions-to-currencies/sdk/model";
import {
  route as billingTransactions,
  type IModel as IBillingTransaction,
} from "@sps/billing/models/transaction/sdk/model";
import type { IPurchaseDetails } from "@sps/ecommerce/models/order/sdk/model";
import { getPostgresClient } from "@sps/shared-backend-database-config";
import { getRequiredEnv } from "../issue-152/test-utils/env";
import { apiPair, concurrentRequests, ok, purchaseHistory } from "./api";
import { createDailySubscription } from "./subscription-fixture";

const hosts = apiPair();
const [primary, secondary] = hosts;

interface ICharge {
  orderId: string;
  invoiceId: string;
  amount: number;
}

interface IPeriod extends ICharge {
  startsAt: string;
  endsAt: string;
  transactionId: string;
}

interface IOrder {
  id: string;
  status: string;
  subscriptionSourceOrderId: string | null;
  subscriptionSourceInvoiceId: string | null;
  subscriptionPeriodInvoiceId: string | null;
  subscriptionPeriodStartsAt: string | null;
  subscriptionPeriodEndsAt: string | null;
  purchaseDetails: IPurchaseDetails;
}

async function postToBoth(path: string, json?: Record<string, unknown>) {
  const replies = await concurrentRequests(
    hosts.map((host) =>
      ok(host, { method: "POST", operator: true, path, json }),
    ),
  );
  for (const reply of replies) {
    expect(reply).toEqual({ data: { ok: true } });
  }
}

async function operatorRecords<T>(
  host: URL,
  path: string,
  filter: Record<string, string>,
) {
  // Construct the normal CRUD SDK for each of the two test API origins.
  const api = factory<T>({ route: path, host: host.origin });
  const data = await api.find({
    params: {
      filters: {
        and: Object.entries(filter).map(([column, value]) => ({
          column,
          method: "eq",
          value,
        })),
      },
    },
    options: {
      cache: "no-store",
      headers: { "X-RBAC-SECRET-KEY": getRequiredEnv("RBAC_SECRET_KEY") },
    },
  });
  if (!data) throw new Error(`Missing records for ${path} on ${host.origin}`);
  return data;
}

afterAll(async () => {
  await getPostgresClient().end();
});

it("charges each period once and starts renewal at the paid deadline despite simultaneous confirmations and retries", async () => {
  const {
    buyer,
    first,
    changePrice,
    openInvoice,
    roleId,
    currencyId,
    cleanup,
  } = await createDailySubscription(primary, 200);
  const subject = `/api/rbac/subjects/${buyer.id}`;
  const orderPath = subject + "/ecommerce-module/orders";
  const history = (host: URL) => purchaseHistory<IOrder>(host, buyer);
  const grants = (host: URL) =>
    operatorRecords<{ id: string }>(host, "/api/rbac/subjects-to-roles", {
      subjectId: buyer.id,
      roleId,
    });
  const postings = (host: URL, invoiceId: string) =>
    operatorRecords<{ transactionId: string }>(
      host,
      billingInvoicesToTransactions,
      {
        invoiceId,
      },
    );

  async function confirm({ orderId, invoiceId }: ICharge) {
    await postToBoth(
      "/api/rbac/subjects/ecommerce-module/orders/payment-intents/dummy/webhook",
      { data: { id: invoiceId } },
    );
    await postToBoth(`/api/ecommerce/orders/${orderId}/check`);
    await postToBoth(subject + "/check");
  }

  async function statement(host: URL, { invoiceId, amount }: ICharge) {
    const paid = await postings(host, invoiceId);
    expect(paid).toMatchObject([
      { invoiceId, transactionId: expect.any(String), variant: "payment" },
    ]);
    const [{ transactionId }] = paid;
    const entries = await operatorRecords<IBillingTransaction>(
      host,
      billingTransactions,
      { id: transactionId },
    );
    expect(entries).toMatchObject([
      {
        id: transactionId,
        kind: "payment",
        state: "posted",
        provider: "dummy",
        purpose: "invoice-payment",
      },
    ]);
    const paidAmount = new Decimal(entries[0].amount);
    expect(paidAmount.toString()).toBe(String(amount));
    return { transactionId, amount: paidAmount.toNumber() };
  }

  async function observe(host: URL, paid: ICharge[], pending?: ICharge) {
    const orders = await history(host);
    expect(orders).toHaveLength(paid.length + (pending ? 1 : 0));
    if (pending) {
      const { orderId, invoiceId, amount } = pending;
      expect(orders.find(({ id }) => id === orderId)).toMatchObject({
        status: "paying",
        subscriptionPeriodInvoiceId: null,
        subscriptionPeriodStartsAt: null,
        subscriptionPeriodEndsAt: null,
        purchaseDetails: {
          invoiceShares: [
            { invoiceId, invoiceAmount: amount, status: "open", currencyId },
          ],
        },
      });
      expect(await postings(host, invoiceId)).toEqual([]);
    }

    const access = await grants(host);
    expect(access).toMatchObject(
      paid.length ? [{ id: expect.any(String) }] : [],
    );
    const periods: IPeriod[] = [];
    for (const charge of paid) {
      const { orderId, invoiceId, amount } = charge;
      const order = orders.find(({ id }) => id === orderId);
      expect(order).toMatchObject({
        status: "delivering",
        subscriptionPeriodInvoiceId: invoiceId,
        purchaseDetails: {
          invoiceShares: [
            { invoiceId, invoiceAmount: amount, status: "paid", currencyId },
          ],
        },
      });
      const startsAt = order?.subscriptionPeriodStartsAt;
      const endsAt = order?.subscriptionPeriodEndsAt;
      if (!startsAt || !endsAt)
        throw new Error("Paid subscription has no period");
      const nextDay = new Date(startsAt);
      nextDay.setDate(nextDay.getDate() + 1);
      expect(new Date(endsAt)).toEqual(nextDay);
      if (orderId !== first.orderId) {
        expect(order).toMatchObject({
          subscriptionSourceOrderId: first.orderId,
          subscriptionSourceInvoiceId: first.invoiceId,
        });
        expect(startsAt).toEqual(periods[0].endsAt);
      }
      periods.push({
        orderId,
        invoiceId,
        startsAt,
        endsAt,
        ...(await statement(host, charge)),
      });
    }
    // The scenario owns this currency, so even unlinked postings are visible.
    const ledger = await operatorRecords<{ transactionId: string }>(
      host,
      billingTransactionsToCurrencies,
      { currencyId },
    );
    expect(ledger.map((row) => row.transactionId).sort()).toEqual(
      periods.map((row) => row.transactionId).sort(),
    );
    return { periods, grantId: access[0]?.id };
  }

  try {
    for (const host of hosts) await observe(host, [], first);
    // A changed price keeps the next period open for buyer confirmation.
    const renewalPrice = 225;
    await changePrice(renewalPrice);
    const start = Date.now();
    await confirm(first);
    const end = Date.now();
    const original = await observe(primary, [first]);
    const startsAt = Date.parse(original.periods[0].startsAt);
    expect(startsAt).toBeGreaterThanOrEqual(start);
    expect(startsAt).toBeLessThanOrEqual(end);
    expect(await observe(secondary, [first])).toEqual(original);
    await confirm(first);
    for (const host of hosts)
      expect(await observe(host, [first])).toEqual(original);

    const {
      data: { orderIds },
    } = await ok<{ data: { orderIds: string[] } }>(secondary, {
      method: "POST",
      jwt: buyer.jwt,
      path: `${orderPath}/${first.orderId}/repeat`,
      data: { mode: "next-period" },
    });
    expect(orderIds).toEqual([expect.any(String)]);
    expect(orderIds[0]).not.toBe(first.orderId);
    const [source] = await history(primary);
    expect(source.purchaseDetails.nextPeriod).toMatchObject({
      orderId: orderIds[0],
      requiresConfirmation: true,
      totals: [{ total: renewalPrice }],
    });

    const renewal = await openInvoice(orderIds[0], renewalPrice);
    expect(renewal.invoiceId).not.toBe(first.invoiceId);
    expect(await observe(secondary, [first], renewal)).toEqual(original);
    await confirm(renewal);
    const both = [first, renewal];
    const renewed = await observe(primary, both);
    expect(renewed.periods[0]).toEqual(original.periods[0]);
    expect(renewed.grantId).toBe(original.grantId);
    expect(renewed.periods[1].transactionId).not.toBe(
      renewed.periods[0].transactionId,
    );
    expect(await observe(secondary, both)).toEqual(renewed);
    await confirm(renewal);
    for (const host of hosts)
      expect(await observe(host, both)).toEqual(renewed);
  } finally {
    await cleanup();
  }
});
