import "reflect-metadata";
import { and, eq } from "drizzle-orm";
import { injectFromBase, injectable } from "inversify";
import { activeRecord, DatabaseRepository } from "@sps/shared-backend-api";
import { Table } from "@sps/billing/models/currency/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  guardRemoval?: (db: Repository["db"], id: string) => Promise<void>;

  protected override async beforeLifecycleChange(
    action: "delete" | "restore" | "destroy",
    record: typeof Table.$inferSelect,
  ) {
    if (action === "restore") {
      return;
    }
    if (!this.guardRemoval) {
      throw new Error("Configuration error. Missing currency removal guard");
    }
    await this.guardRemoval(this.db, record.id);
  }

  async lock(id: string) {
    const [currency] = await this.db
      .select()
      .from(Table)
      .where(and(activeRecord(Table), eq(Table.id, id)))
      .for("update");
    return currency;
  }
}
