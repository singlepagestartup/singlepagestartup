import { and, eq, inArray, notInArray, or } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { Table as Invoice } from "@sps/billing/models/invoice/backend/repository/database";
import { Table as Intent } from "@sps/billing/models/payment-intent/backend/repository/database";
import { Table as Receipt } from "@sps/billing/relations/invoices-to-transactions/backend/repository/database";
import { Table as Document } from "@sps/billing/relations/payment-intents-to-invoices/backend/repository/database";

/** Call before removing the fixture's receipts. Their FK cascade removes
 * the links but leaves both paid documents behind. */
export async function removeFixtureWalletPayments(
  db: Pick<PostgresJsDatabase, "transaction">,
  transactionIds: string[],
  currencyIds: string[],
) {
  if (!transactionIds.length || !currencyIds.length) return;
  await db.transaction(async (tx) => {
    const rows = await tx
      .select({ invoiceId: Invoice.id, intentId: Intent.id })
      .from(Invoice)
      .innerJoin(Document, eq(Document.invoiceId, Invoice.id))
      .innerJoin(Intent, eq(Intent.id, Document.paymentIntentId))
      .where(
        and(
          eq(Invoice.provider, "wallet"),
          inArray(Invoice.providerId, transactionIds),
          eq(Intent.checkoutProvider, "wallet"),
          inArray(Intent.checkoutCurrencyId, currencyIds),
        ),
      );
    if (!rows.length) return;
    const invoices = [...new Set(rows.map(({ invoiceId }) => invoiceId))];
    const intents = [...new Set(rows.map(({ intentId }) => intentId))];
    const shared = await tx.$count(
      Receipt,
      and(
        inArray(Receipt.invoiceId, invoices),
        notInArray(Receipt.transactionId, transactionIds),
      ),
    );
    const links = await tx.$count(
      Document,
      or(
        inArray(Document.invoiceId, invoices),
        inArray(Document.paymentIntentId, intents),
      ),
    );
    if (
      shared ||
      links !== rows.length ||
      invoices.length !== rows.length ||
      intents.length !== rows.length
    ) {
      throw new Error("Cannot remove shared wallet payment documents");
    }
    await tx.delete(Intent).where(inArray(Intent.id, intents));
    await tx.delete(Invoice).where(inArray(Invoice.id, invoices));
    if (
      (await tx.$count(Intent, inArray(Intent.id, intents))) ||
      (await tx.$count(Invoice, inArray(Invoice.id, invoices)))
    ) {
      throw new Error("Fixture wallet payment documents remain");
    }
  });
}
