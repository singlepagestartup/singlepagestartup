import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { and, eq, sql } from "drizzle-orm";
import { activeRecord, DatabaseRepository } from "@sps/shared-backend-api";
import { Table } from "@sps/billing/models/wallet/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  // A single UPDATE serializes the policy change with lockAccounts on the same row.
  async updateNegativeBalancePolicy(id: string, allowNegativeBalance: boolean) {
    const [wallet] = await this.db
      .update(Table)
      .set({
        allowNegativeBalance,
        updatedAt: sql`greatest(statement_timestamp() at time zone 'UTC', ${Table.updatedAt} + interval '1 millisecond')`,
      })
      .where(and(activeRecord(Table), this.writeScope, eq(Table.id, id)))
      .returning({
        id: Table.id,
        allowNegativeBalance: Table.allowNegativeBalance,
      });
    return wallet;
  }
}
