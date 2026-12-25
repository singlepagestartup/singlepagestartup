import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  activeRecord,
  DatabaseRepository,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import { Table } from "@sps/billing/relations/invoices-to-transactions/backend/repository/database";

import { and, eq, sql } from "drizzle-orm";
import { Table as Transaction } from "@sps/billing/models/transaction/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  protected override async beforeLifecycleChange() {
    throw new Error(
      "Conflict error. Financial ledger entries cannot be removed or restored",
    );
  }

  async creditedAmount(invoiceId: string): Promise<string> {
    await this.trackRead({
      and: [{ column: "invoiceId", method: "eq", value: invoiceId }],
    });
    await trackRepositoryRead(Transaction, this.db);
    const [row] = await this.db
      .select({
        amount: sql<string>`coalesce(sum(${Transaction.amount}), 0)::text`,
      })
      .from(Table)
      .innerJoin(Transaction, eq(Transaction.id, Table.transactionId))
      .where(
        and(
          activeRecord(Table),
          eq(Table.invoiceId, invoiceId),
          eq(Table.variant, "wallet-deposit"),
        ),
      );
    return row.amount;
  }
}
