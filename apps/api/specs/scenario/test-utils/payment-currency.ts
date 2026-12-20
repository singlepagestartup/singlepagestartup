import { eq, inArray } from "drizzle-orm";
import { api as billingModuleCurrencyApi } from "@sps/billing/models/currency/sdk/server";
import { api as billingModulePaymentIntentsToCurrenciesApi } from "@sps/billing/relations/payment-intents-to-currencies/sdk/server";
import { Table as Transaction } from "@sps/billing/models/transaction/backend/repository/database";
import { Table as InvoiceTransaction } from "@sps/billing/relations/invoices-to-transactions/backend/repository/database";
import { getDrizzle } from "@sps/shared-backend-database-config";

interface IPaymentFixture {
  host: string;
  headers: Record<string, string>;
  provider: string;
  invoiceId: string;
  paymentIntentId: string;
}

export async function attachPaymentCurrency({
  host,
  headers,
  provider,
  invoiceId,
  paymentIntentId,
}: IPaymentFixture) {
  const slug =
    provider === "telegram-star"
      ? "telegram-star"
      : provider === "paykeeper"
        ? "rub"
        : "usd";
  const request = { host, options: { headers } };
  const currencies = await billingModuleCurrencyApi.find({
    ...request,
    params: {
      filters: { and: [{ column: "slug", method: "eq", value: slug }] },
    },
  });
  const currency = currencies?.find((item) => item.slug === slug);
  if (!currency) throw new Error(`Missing currency fixture for ${slug}`);
  const link = await billingModulePaymentIntentsToCurrenciesApi.create({
    ...request,
    data: { paymentIntentId, currencyId: currency.id },
  });

  return async () => {
    // Posted transactions are read-only through the API. Select only postings
    // created for this disposable invoice, before deleting its relations.
    const db = getDrizzle({});
    const postings = db
      .select({ id: InvoiceTransaction.transactionId })
      .from(InvoiceTransaction)
      .where(eq(InvoiceTransaction.invoiceId, invoiceId));
    await db.delete(Transaction).where(inArray(Transaction.id, postings));
    await billingModulePaymentIntentsToCurrenciesApi.delete({
      ...request,
      id: link.id,
    });
  };
}
