import "reflect-metadata";
import { injectable, injectFromBase } from "inversify";
import { and, eq, ne, or, sql } from "drizzle-orm";
import {
  DatabaseRepository,
  trackRepositoryRead,
  consistencyContext,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/models/work-attempt/backend/repository/database";
import { Table as TaskStageLink } from "@sps/rbac/relations/work-attempts-to-crm-module-tasks-to-stages/backend/repository/database";
@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async hasUnfinishedOrReplyAttempt(eventId: string) {
    // Completed intermediate steps are reused by their step key on the next preparation.
    await trackRepositoryRead(TaskStageLink, this.db, {
      and: [
        { column: "crmModuleTaskStageEventId", method: "eq", value: eventId },
      ],
    });
    await trackRepositoryRead(Table, this.db);
    const [attempt] = await this.db
      .select({ id: Table.id })
      .from(Table)
      .innerJoin(TaskStageLink, eq(Table.id, TaskStageLink.workAttemptId))
      .where(
        and(
          eq(TaskStageLink.crmModuleTaskStageEventId, eventId),
          or(ne(Table.state, "delivered"), eq(Table.stepKey, "reply")),
        ),
      )
      .limit(1);
    return Boolean(attempt);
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
