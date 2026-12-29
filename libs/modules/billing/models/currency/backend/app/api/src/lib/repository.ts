import "reflect-metadata";
import { and, eq } from "drizzle-orm";
import { injectFromBase, injectable } from "inversify";
import { activeRecord, DatabaseRepository } from "@sps/shared-backend-api";
import { Table } from "@sps/billing/models/currency/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async lock(id: string, mode: "update" | "share" = "update") {
    await this.trackRead({ and: [{ column: "id", method: "eq", value: id }] });
    const [currency] = await this.db
      .select()
      .from(Table)
      .where(and(activeRecord(Table), eq(Table.id, id)))
      .for(mode);
    return currency;
  }
}
