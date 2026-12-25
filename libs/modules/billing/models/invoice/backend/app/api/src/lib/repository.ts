import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  activeRecord,
  DatabaseRepository,
  consistencyContext,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import { and, eq, sql } from "drizzle-orm";
import { Table } from "@sps/billing/models/invoice/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  protected override async beforeLifecycleChange(
    _action: "delete" | "restore" | "destroy",
    record: typeof Table.$inferSelect,
  ) {
    if (record.provider === "wallet" || record.variant === "service-result") {
      throw new Error(
        "Permission error. Wallet checkout invoices are server managed",
      );
    }
    if (record.status === "paid") {
      throw new Error(
        "Conflict error. Paid invoices belong to the payment history",
      );
    }
  }

  async walletAmount(id: string) {
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "id", method: "eq", value: id }],
    });
    const [row] = await this.db
      .select({ amount: sql<string>`${Table.amount}::text` })
      .from(Table)
      .where(and(activeRecord(Table), eq(Table.id, id)));
    return row?.amount;
  }

  async insertWalletInvoice(amount: string) {
    const [invoice] = await this.db
      .insert(Table)
      .values({
        amount: sql`${amount}::numeric`,
        provider: "wallet",
        status: "draft",
      })
      .returning();
    return invoice;
  }

  async lockForSettlement(id: string) {
    if (!consistencyContext.getStore()?.database) {
      throw new Error("Invoice settlement lock requires an owner transaction");
    }
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "id", method: "eq", value: id }],
    });
    await this.db
      .select({ id: Table.id })
      .from(Table)
      .where(and(activeRecord(Table), eq(Table.id, id)))
      .for("update");
  }
}
