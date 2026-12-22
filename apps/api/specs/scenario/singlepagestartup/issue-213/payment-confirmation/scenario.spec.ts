import { randomUUID } from "node:crypto";
import Decimal from "decimal.js";
import { eq, inArray } from "drizzle-orm";
import { Table as Transaction } from "@sps/billing/models/transaction/backend/repository/database";
import { Table as InvoiceTransaction } from "@sps/billing/relations/invoices-to-transactions/backend/repository/database";
import { Table as TransactionCurrency } from "@sps/billing/relations/transactions-to-currencies/backend/repository/database";
import {
  getDrizzle,
  getPostgresClient,
} from "@sps/shared-backend-database-config";
import { apiPair, ok } from "../api";

interface IInvoice {
  id: string;
  amount: number;
  status: string;
  provider: string;
  providerId: string;
  updatedAt: string;
}

interface IIntent {
  status: string;
  updatedAt: string;
}

const [primary, secondary] = apiPair();
const invoiceRoute = "/api/billing/invoices";
const intentRoute = "/api/billing/payment-intents";
const callbackRoute =
  "/api/rbac/subjects/ecommerce-module/orders/payment-intents/dummy/webhook";

afterAll(async () => {
  await getPostgresClient().end();
});

it("posts one payment when two local API processes confirm the same open invoice and the provider retries", async () => {
  const cleanup: (() => Promise<unknown>)[] = [];
  const database = getDrizzle({});

  async function create(path: string, data: Record<string, unknown>) {
    const { data: record } = await ok<{ data: { id: string } }>(primary, {
      method: "POST",
      path,
      operator: true,
      data,
    });
    cleanup.unshift(() =>
      ok(primary, {
        method: "DELETE",
        path: `${path}/${record.id}`,
        operator: true,
      }),
    );
    return record.id;
  }

  try {
    const amount = 127.35;
    const slug = `scenario-payment-${randomUUID()}`;
    const currencyId = await create("/api/billing/currencies", {
      slug,
      title: slug,
      symbol: "$",
      isDefault: false,
      minorUnitDigits: 2,
    });
    const intentId = await create(intentRoute, { amount });
    await create("/api/billing/payment-intents-to-currencies", {
      paymentIntentId: intentId,
      currencyId,
    });
    const providerId = randomUUID();
    const invoiceId = await create(invoiceRoute, {
      amount,
      status: "open",
      provider: "dummy",
      providerId,
    });
    await create("/api/billing/payment-intents-to-invoices", {
      paymentIntentId: intentId,
      invoiceId,
    });
    cleanup.unshift(async () => {
      // These posted records belong to the fixture invoice and are protected by the public transaction API.
      const postings = database
        .select({ id: InvoiceTransaction.transactionId })
        .from(InvoiceTransaction)
        .where(eq(InvoiceTransaction.invoiceId, invoiceId));
      await database
        .delete(Transaction)
        .where(inArray(Transaction.id, postings));
    });

    const invoice = (host: URL) =>
      ok<{ data: IInvoice }>(host, {
        path: `${invoiceRoute}/${invoiceId}`,
        operator: true,
      });
    const intent = (host: URL) =>
      ok<{ data: IIntent }>(host, {
        path: `${intentRoute}/${intentId}`,
        operator: true,
      });
    const paymentLinks = () =>
      database
        .select()
        .from(InvoiceTransaction)
        .where(eq(InvoiceTransaction.invoiceId, invoiceId));
    const confirm = (host: URL) =>
      ok<{ data: { ok: true } }>(host, {
        method: "POST",
        path: callbackRoute,
        operator: true,
        json: { data: { id: invoiceId } },
      });

    expect((await invoice(primary)).data.status).toBe("open");
    expect((await intent(secondary)).data.status).toBe(
      "requires_payment_method",
    );
    expect(await paymentLinks()).toEqual([]);

    // Both requests must finish before teardown, even if one of the instances fails.
    const acknowledgment = { data: { ok: true } };
    const confirmations = await Promise.allSettled([
      confirm(primary),
      confirm(secondary),
    ]);
    expect(confirmations).toEqual([
      { status: "fulfilled", value: acknowledgment },
      { status: "fulfilled", value: acknowledgment },
    ]);

    const paid = (await invoice(secondary)).data;
    const succeeded = (await intent(primary)).data;
    expect(paid).toMatchObject({
      id: invoiceId,
      status: "paid",
      provider: "dummy",
      providerId,
      amount,
    });
    expect(succeeded.status).toBe("succeeded");
    const links = await paymentLinks();
    expect(links).toEqual([expect.objectContaining({ variant: "payment" })]);
    const transactionId = links[0].transactionId;
    const [posting] = await database
      .select()
      .from(Transaction)
      .where(eq(Transaction.id, transactionId));
    expect(posting).toMatchObject({
      kind: "payment",
      state: "posted",
      purpose: "invoice-payment",
      provider: "dummy",
    });
    expect(new Decimal(posting.amount).eq(amount)).toBe(true);
    expect(
      await database
        .select()
        .from(TransactionCurrency)
        .where(eq(TransactionCurrency.transactionId, transactionId)),
    ).toEqual([
      expect.objectContaining({ currencyId, variant: "denomination" }),
    ]);

    await expect(confirm(secondary)).resolves.toEqual(acknowledgment);
    expect(await paymentLinks()).toEqual(links);
    expect((await invoice(primary)).data).toEqual(paid);
    expect((await intent(secondary)).data).toEqual(succeeded);
  } finally {
    const failures: unknown[] = [];
    for (const dispose of cleanup) {
      try {
        await dispose();
      } catch (error) {
        failures.push(error);
      }
    }
    if (failures.length) {
      throw new AggregateError(
        failures,
        "Issue 213 payment confirmation fixture cleanup failed",
      );
    }
  }
});
