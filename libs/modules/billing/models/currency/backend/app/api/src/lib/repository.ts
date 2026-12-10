import "reflect-metadata";
import { eq } from "drizzle-orm";
import { injectFromBase, injectable } from "inversify";
import { DatabaseRepository } from "@sps/shared-backend-api";
import { Table } from "@sps/billing/models/currency/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async lock(id: string) {
    const [currency] = await this.db
      .select()
      .from(Table)
      .where(eq(Table.id, id))
      .for("update");
    return currency;
  }
}
