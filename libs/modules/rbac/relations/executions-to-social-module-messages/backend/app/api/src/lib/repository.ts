import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { sql } from "drizzle-orm";
import {
  consistencyContext,
  DatabaseRepository,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/relations/executions-to-social-module-messages/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  withExecutionLock<T>(executionId: string, operation: () => Promise<T>) {
    const run = async () => {
      await this.db.execute(
        sql`select pg_advisory_xact_lock(hashtext(${"rbac.execution.message:" + executionId}))`,
      );
      return operation();
    };
    if (consistencyContext.getStore()?.database) {
      return run();
    }
    return withConsistencyTransaction(this.db, run);
  }
}
