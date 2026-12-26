import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { activeRecord, DatabaseRepository } from "@sps/shared-backend-api";
import { and, eq } from "drizzle-orm";
import { Table } from "@sps/ecommerce/relations/orders-to-products/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async lockLine(id: string) {
    await this.trackRead({ and: [{ column: "id", method: "eq", value: id }] });
    await this.db
      .select({ id: Table.id })
      .from(Table)
      .where(and(activeRecord(Table), eq(Table.id, id)))
      .for("update");
  }
}
