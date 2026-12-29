import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { sql } from "drizzle-orm";
import {
  consistencyContext,
  DatabaseRepository,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/relations/executions-to-crm-module-tasks-to-stages/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async withExecutionLock<T>(executionId: string, operation: () => Promise<T>) {
    const run = async () => {
      await this.db.execute(
        sql`select pg_advisory_xact_lock(hashtext(${"rbac.execution.stage:" + executionId}))`,
      );
      return operation();
    };
    if (consistencyContext.getStore()?.database) {
      return run();
    }
    return withConsistencyTransaction(this.db, run);
  }
}
