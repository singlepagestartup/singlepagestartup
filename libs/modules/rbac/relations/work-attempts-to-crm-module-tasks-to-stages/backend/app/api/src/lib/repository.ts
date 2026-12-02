import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { inArray, sql } from "drizzle-orm";
import {
  consistencyContext,
  DatabaseRepository,
  trackRepositoryRead,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { Table as TaskStage } from "@sps/crm/relations/tasks-to-stages/backend/repository/database/src/lib/schema";
import { Table } from "@sps/rbac/relations/work-attempts-to-crm-module-tasks-to-stages/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async withAttemptLock<T>(attemptId: string, operation: () => Promise<T>) {
    const run = async () => {
      await this.db.execute(
        sql`select pg_advisory_xact_lock(hashtext(${"rbac.attempt.stage:" + attemptId}))`,
      );
      return operation();
    };
    if (consistencyContext.getStore()?.database) {
      return run();
    }
    return withConsistencyTransaction(this.db, run);
  }

  async validateTaskStage(stageId: string, eventId?: string | null) {
    const ids = eventId ? [stageId, eventId] : [stageId];
    await trackRepositoryRead(TaskStage, this.db, {
      and: [{ column: "id", method: "inArray", value: ids }],
    });
    const rows = await this.db
      .select({
        id: TaskStage.id,
        taskId: TaskStage.taskId,
        variant: TaskStage.variant,
      })
      .from(TaskStage)
      .where(inArray(TaskStage.id, ids));
    const stage = rows.find(({ id }) => id === stageId);
    if (!stage || stage.variant === "history") {
      throw new Error(
        "Validation error. Work attempt requires a stable CRM stage",
      );
    }
    if (eventId) {
      const event = rows.find(({ id }) => id === eventId);
      if (
        !event ||
        event.variant !== "history" ||
        event.taskId !== stage.taskId
      ) {
        throw new Error(
          "Validation error. The work event must belong to the linked task",
        );
      }
    }
  }
}
