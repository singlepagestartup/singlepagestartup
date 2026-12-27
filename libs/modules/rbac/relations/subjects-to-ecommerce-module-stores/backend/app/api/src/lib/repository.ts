import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { sql } from "drizzle-orm";
import {
  DatabaseRepository,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/relations/subjects-to-ecommerce-module-stores/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  withAssistantLock<T>(
    storeId: string,
    customerId: string,
    operation: () => Promise<T>,
  ) {
    return withConsistencyTransaction(this.db, async () => {
      await this.db.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${"assistant:" + storeId + ":" + customerId}, 0))`,
      );
      return operation();
    });
  }
}
