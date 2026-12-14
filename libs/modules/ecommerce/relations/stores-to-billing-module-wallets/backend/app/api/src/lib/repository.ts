import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { sql } from "drizzle-orm";
import {
  DatabaseRepository,
  consistencyContext,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { Table } from "@sps/ecommerce/relations/stores-to-billing-module-wallets/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async withLocks<T>(
    keys: string[],
    run: () => Promise<T>,
    savepoint = false,
  ): Promise<T> {
    const locked = async () => {
      for (const key of [...new Set(keys)].sort()) {
        await this.db.execute(
          sql`select pg_advisory_xact_lock(hashtextextended(${"ecommerce-bank:" + key}, 0))`,
        );
      }
      return run();
    };
    if (consistencyContext.getStore()?.database && !savepoint) {
      return locked();
    }
    return withConsistencyTransaction(this.db, locked);
  }
}
