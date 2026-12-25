import "reflect-metadata";
import { eq } from "drizzle-orm";
import { injectFromBase, injectable } from "inversify";
import {
  DatabaseRepository,
  consistencyContext,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import { Table } from "@sps/billing/relations/payment-intents-to-invoices/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async lockInvoiceLinks(invoiceId: string) {
    if (!consistencyContext.getStore()?.database) {
      throw new Error(
        "Conflict error. Releasing a checkout requires an owner transaction",
      );
    }
    await trackRepositoryRead(
      Table,
      this.db,
      {
        and: [{ column: "invoiceId", method: "eq", value: invoiceId }],
      },
      { endpoints: false },
    );
    return this.db
      .select()
      .from(Table)
      .where(eq(Table.invoiceId, invoiceId))
      .for("update");
  }
}
