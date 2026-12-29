import { and, eq, sql } from "drizzle-orm";
import { createService as createTransaction } from "@sps/billing/models/transaction/backend/app/api/src/lib/bootstrap";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/billing/relations/invoices-to-transactions/backend/repository/database";

@injectable()
@injectFromBase()
export class Service extends CRUDService<typeof Table.$inferSelect> {
  protected override async beforeLifecycleChange() {
    throw new Error(
      "Conflict error. Financial ledger entries cannot be removed or restored",
    );
  }

  async payment(invoiceId: string) {
    const links = await this.find({
      params: {
        filters: {
          and: [
            { column: "invoiceId", method: "eq", value: invoiceId },
            { column: "variant", method: "eq", value: "payment" },
          ],
        },
      },
    });
    if (links.length > 1) {
      throw new Error(
        "Conflict error. Invoice has multiple payment transactions",
      );
    }
    return links[0];
  }

  async creditedAmount(invoiceId: string): Promise<string> {
    const link = this.readProjection("invoice_credits");
    await link.track({
      and: [{ column: "invoiceId", method: "eq", value: invoiceId }],
    });
    const transaction = createTransaction(this.appAssembly).ledgerProjection(
      "invoice_deposits",
    );
    await transaction.track();
    const [row] = await this.readQueries
      .select({
        amount: sql<string>`coalesce(sum(${transaction.records.amount}), 0)::text`,
      })
      .from(link.records)
      .innerJoin(
        transaction.records,
        eq(transaction.records.id, link.records.transactionId),
      )
      .where(
        and(
          eq(link.records.invoiceId, invoiceId),
          eq(link.records.variant, "wallet-deposit"),
        ),
      );
    return row.amount;
  }
}
