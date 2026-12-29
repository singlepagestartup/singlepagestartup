import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { DatabaseRepository } from "@sps/shared-backend-api";
import { Table } from "@sps/ecommerce/relations/attributes-to-billing-module-currencies/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async insertBankCurrencies(rows: (typeof Table.$inferInsert)[]) {
    if (rows.length) await this.db.insert(Table).values(rows);
  }
}
