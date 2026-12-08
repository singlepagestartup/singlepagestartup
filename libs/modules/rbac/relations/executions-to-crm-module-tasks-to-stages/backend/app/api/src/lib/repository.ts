import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { and, asc, eq, inArray, like, lt, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import {
  consistencyContext,
  DatabaseRepository,
  trackRepositoryRead,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { Table as TaskStage } from "@sps/crm/relations/tasks-to-stages/backend/repository/database/src/lib/schema";
import { Table as Execution } from "@sps/rbac/models/execution/backend/repository/database";
import { Table } from "@sps/rbac/relations/executions-to-crm-module-tasks-to-stages/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async pendingStageEntries(input: {
    limit: number;
    taskId?: string;
    eventId?: string;
    includeDeferred?: boolean;
  }) {
    const originLink = alias(Table, "stage_decision_origin");
    const origin = alias(TaskStage, "pending_stage_decision");
    await trackRepositoryRead(Table, this.db);
    await trackRepositoryRead(TaskStage, this.db);
    await trackRepositoryRead(Execution, this.db);
    return this.db
      .select({
        eventId: origin.id,
        decisionExecutionId: Execution.id,
        stageStateId: TaskStage.id,
        stageRevision: TaskStage.revision,
        taskId: TaskStage.taskId,
      })
      .from(Table)
      .innerJoin(TaskStage, eq(TaskStage.id, Table.crmModuleTaskStageId))
      .innerJoin(Execution, eq(Execution.id, Table.executionId))
      .innerJoin(
        originLink,
        and(
          eq(originLink.executionId, Execution.id),
          eq(originLink.variant, "event"),
        ),
      )
      .innerJoin(
        origin,
        and(
          eq(origin.id, originLink.crmModuleTaskStageId),
          eq(origin.taskId, TaskStage.taskId),
        ),
      )
      .where(
        and(
          eq(Table.variant, "stage"),
          eq(TaskStage.variant, "current"),
          eq(Table.appliedRevision, TaskStage.revision),
          or(
            eq(Execution.stepKey, "stage-check"),
            like(Execution.stepKey, "stage-entry:%:stage-check"),
          ),
          eq(Execution.state, "delivered"),
          eq(origin.pending, true),
          input.includeDeferred
            ? undefined
            : sql`(${origin.detail}->>'preparationFailures' is null or ${origin.queuedAt} <= clock_timestamp())`,
          input.taskId ? eq(TaskStage.taskId, input.taskId) : undefined,
          input.eventId ? eq(origin.id, input.eventId) : undefined,
        ),
      )
      .orderBy(asc(origin.queuedAt), asc(origin.revision))
      .limit(input.limit);
  }

  async proposalSelections(executionIds: string[]) {
    if (!executionIds.length) {
      return [];
    }
    await trackRepositoryRead(Execution, this.db, {
      and: [{ column: "id", method: "inArray", value: executionIds }],
    });
    return this.db
      .select({ executionId: Execution.id, result: Execution.result })
      .from(Execution)
      .where(
        and(
          inArray(Execution.id, executionIds),
          eq(Execution.state, "delivered"),
        ),
      );
  }

  async eventCauses(eventIds: string[]) {
    const originLink = alias(Table, "originating_execution_event");
    const origin = alias(TaskStage, "originating_work_event");
    await trackRepositoryRead(Table, this.db);
    await trackRepositoryRead(TaskStage, this.db);
    return this.db
      .select({ id: Table.crmModuleTaskStageId, causeId: origin.id })
      .from(Table)
      .innerJoin(TaskStage, eq(TaskStage.id, Table.crmModuleTaskStageId))
      .innerJoin(
        originLink,
        and(
          eq(originLink.executionId, Table.executionId),
          eq(originLink.variant, "event"),
        ),
      )
      .innerJoin(
        origin,
        and(
          eq(origin.id, originLink.crmModuleTaskStageId),
          eq(origin.taskId, TaskStage.taskId),
          eq(origin.variant, "history"),
          lt(origin.revision, TaskStage.revision),
        ),
      )
      .where(
        and(
          inArray(Table.crmModuleTaskStageId, eventIds),
          or(
            and(
              eq(Table.variant, "cart-proposal"),
              eq(TaskStage.kind, "customer-cart-approved"),
            ),
            and(
              inArray(Table.variant, ["model-result", "transition"]),
              eq(TaskStage.kind, "transitioned"),
            ),
          ),
        ),
      );
  }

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

  async validateTaskStage(
    stageId: string,
    eventId?: string | null,
    appliedRevision?: number,
  ) {
    const ids = eventId ? [stageId, eventId] : [stageId];
    await trackRepositoryRead(TaskStage, this.db, {
      and: [{ column: "id", method: "inArray", value: ids }],
    });
    const rows = await this.db
      .select({
        id: TaskStage.id,
        taskId: TaskStage.taskId,
        variant: TaskStage.variant,
        revision: TaskStage.revision,
      })
      .from(TaskStage)
      .where(inArray(TaskStage.id, ids));
    const stage = rows.find(({ id }) => id === stageId);
    if (!stage || stage.variant === "history") {
      throw new Error(
        "Validation error. Execution requires a stable CRM stage",
      );
    }
    if (
      appliedRevision !== undefined &&
      (stage.variant !== "current" || stage.revision !== appliedRevision)
    ) {
      throw new Error(
        "Conflict error. The execution destination stage has changed",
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
