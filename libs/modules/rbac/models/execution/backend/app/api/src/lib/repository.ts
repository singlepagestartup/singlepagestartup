import "reflect-metadata";
import { injectable, injectFromBase } from "inversify";
import { and, eq, ne, or, sql } from "drizzle-orm";
import {
  DatabaseRepository,
  trackRepositoryRead,
  consistencyContext,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/models/execution/backend/repository/database";
import { Table as TaskStageLink } from "@sps/rbac/relations/executions-to-crm-module-tasks-to-stages/backend/repository/database";
@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async hasUnfinishedOrReplyExecution(eventId: string) {
    // Completed intermediate steps are reused by their step key on the next preparation.
    await trackRepositoryRead(TaskStageLink, this.db, {
      and: [
        { column: "variant", method: "eq", value: "stage" },
        { column: "crmModuleTaskStageEventId", method: "eq", value: eventId },
      ],
    });
    await trackRepositoryRead(Table, this.db);
    const [execution] = await this.db
      .select({ id: Table.id })
      .from(Table)
      .innerJoin(TaskStageLink, eq(Table.id, TaskStageLink.executionId))
      .where(
        and(
          eq(TaskStageLink.variant, "stage"),
          eq(TaskStageLink.crmModuleTaskStageEventId, eventId),
          or(ne(Table.state, "delivered"), eq(Table.stepKey, "reply")),
        ),
      )
      .limit(1);
    return Boolean(execution);
  }

  async atomic<T>(key: string, operation: () => Promise<T>): Promise<T> {
    const run = async () => {
      await this.db.execute(
        sql`select pg_advisory_xact_lock(hashtext(${"rbac.work:" + key}))`,
      );
      return operation();
    };
    if (consistencyContext.getStore()?.database) {
      return run();
    }
    return withConsistencyTransaction(this.db, run);
  }
}
