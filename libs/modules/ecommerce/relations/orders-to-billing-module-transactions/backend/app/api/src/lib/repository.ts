import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  DatabaseRepository,
  consistencyContext,
  trackRepositoryRead,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { Table } from "@sps/ecommerce/relations/orders-to-billing-module-transactions/backend/repository/database";
import { eq, sql } from "drizzle-orm";
@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async hasOrderTransactions(orderId: string) {
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "orderId", method: "eq", value: orderId }],
    });
    const [record] = await this.db
      .select({ id: Table.id })
      .from(Table)
      .where(eq(Table.orderId, orderId))
      .limit(1);
    return Boolean(record);
  }

  withReceipt<T>(id: string, run: () => Promise<T>): Promise<T> {
    const execute = async () => {
      await this.db.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${"ecommerce-allocation:" + id},0))`,
      );
      return run();
    };
    if (consistencyContext.getStore()?.database) {
      return execute();
    }
    return withConsistencyTransaction(this.db, execute);
  }
}
