import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  DatabaseRepository,
  trackRepositoryRead,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import {
  and,
  asc,
  notExists,
  or,
  notInArray,
  ne,
  isNull,
  desc,
  eq,
  gte,
  getTableColumns,
  inArray,
  lt,
  lte,
  sql,
} from "drizzle-orm";
import { Table } from "@sps/crm/relations/tasks-to-stages/backend/repository/database";
import type {
  IPageInput,
  TEvidenceKind,
} from "@sps/crm/models/funnel/sdk/model";

import { alias } from "drizzle-orm/pg-core";
import { Table as Stage } from "@sps/crm/models/stage/backend/repository/database";
import { Table as FunnelTask } from "@sps/crm/relations/funnels-to-tasks/backend/repository/database";
import { Table as FunnelStage } from "@sps/crm/relations/funnels-to-stages/backend/repository/database";
import { Table as Task } from "@sps/crm/models/task/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  transaction<T>(operation: () => Promise<T>) {
    return withConsistencyTransaction(this.db, operation);
  }

  async stageContexts(eventIds: string[]) {
    await trackRepositoryRead(Stage, this.db);
    await trackRepositoryRead(Table, this.db);
    await trackRepositoryRead(FunnelTask, this.db);
    const history = alias(Table, "earlier_task_history");
    const previous = this.db
      .select({ stageId: history.stageId })
      .from(history)
      .where(
        and(
          eq(history.taskId, Table.taskId),
          eq(history.variant, "history"),
          lt(history.revision, Table.revision),
          inArray(Table.kind, ["transitioned", "migrated"]),
        ),
      )
      .orderBy(desc(history.revision))
      .limit(1)
      .as("previous_task_history");
    const previousStage = alias(Stage, "previous_task_history_stage");
    const stageState = alias(Table, "event_stage_state");
    const request = alias(Table, "event_work_request");
    const cause = alias(Table, "event_cause");
    return this.db
      .select({
        id: Table.id,
        key: Stage.key,
        kind: Table.kind,
        publication: FunnelTask.funnelId,
        previousStageId: sql<string | null>`case
          when ${Table.kind} = 'transitioned' and ${Table.status} = 'closed' then ${Stage.key}
          when ${Table.kind} in ('transitioned', 'migrated') then ${previousStage.key}
        end`,
        workRequestEventId: request.id,
        causeId: sql<string | null>`coalesce(${stageState.id}, ${cause.id})`,
      })
      .from(Table)
      .innerJoin(Stage, eq(Stage.id, Table.stageId))
      .leftJoin(
        FunnelTask,
        and(
          eq(FunnelTask.taskId, Table.taskId),
          eq(FunnelTask.variant, "primary"),
        ),
      )
      .leftJoinLateral(previous, sql`true`)
      .leftJoin(previousStage, eq(previousStage.id, previous.stageId))
      .leftJoin(
        stageState,
        and(
          eq(Table.kind, "stage-entry"),
          eq(stageState.taskId, Table.taskId),
          eq(stageState.stageId, Table.stageId),
          ne(stageState.variant, "history"),
        ),
      )
      .leftJoin(
        request,
        and(
          eq(request.taskId, Table.taskId),
          eq(request.variant, "history"),
          eq(request.revision, this.workRequestRevision()),
          lt(request.revision, Table.revision),
        ),
      )
      .leftJoin(
        cause,
        and(
          eq(cause.taskId, Table.taskId),
          eq(cause.variant, "history"),
          eq(
            cause.revision,
            sql`case when ${Table.kind} = 'customer-work-resumed'
            then (${Table.detail}->>'sourceRevision')::integer
            else (${Table.detail}->>'causeRevision')::integer end`,
          ),
          lt(cause.revision, Table.revision),
        ),
      )
      .where(inArray(Table.id, eventIds));
  }

  async eventRevision(taskId: string, id: string, beforeRevision: number) {
    const [row] = await this.db
      .select({ revision: Table.revision })
      .from(Table)
      .where(
        and(
          eq(Table.id, id),
          eq(Table.taskId, taskId),
          eq(Table.variant, "history"),
          lt(Table.revision, beforeRevision),
        ),
      );
    if (!row) {
      throw new Error(
        "Conflict error. The source event must belong to this task",
      );
    }
    return row.revision;
  }

  async funnelStages(funnelId: string, keys: string[]) {
    await trackRepositoryRead(Stage, this.db);
    await trackRepositoryRead(FunnelStage, this.db, {
      and: [{ column: "funnelId", method: "eq", value: funnelId }],
    });
    return this.db
      .select({ id: Stage.id, key: Stage.key })
      .from(Stage)
      .innerJoin(FunnelStage, eq(FunnelStage.stageId, Stage.id))
      .where(and(eq(FunnelStage.funnelId, funnelId), inArray(Stage.key, keys)));
  }

  async retainedStages(
    taskId: string,
    configuredKeys: string[],
    closed: boolean,
  ) {
    await trackRepositoryRead(Stage, this.db);
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "taskId", method: "eq", value: taskId }],
    });
    return this.db
      .select({ stage: Stage })
      .from(Table)
      .innerJoin(Stage, eq(Stage.id, Table.stageId))
      .where(
        and(
          eq(Table.taskId, taskId),
          ne(Table.variant, "history"),
          notInArray(Stage.key, configuredKeys),
          closed
            ? undefined
            : inArray(Table.variant, ["completed", "closed", "current"]),
        ),
      )
      .orderBy(asc(Table.createdAt), asc(Stage.key));
  }

  async stageForTask(taskId: string, key: string) {
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "taskId", method: "eq", value: taskId }],
    });
    await trackRepositoryRead(Stage, this.db);
    const [row] = await this.db
      .select({ stage: Stage })
      .from(Table)
      .innerJoin(Stage, eq(Stage.id, Table.stageId))
      .where(
        and(
          eq(Table.taskId, taskId),
          ne(Table.variant, "history"),
          eq(Stage.key, key),
        ),
      );
    if (!row) {
      throw new Error("Consistency error. Stage has no state for this task");
    }
    return row.stage;
  }

  async stateForTask(taskId: string, key: string) {
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "taskId", method: "eq", value: taskId }],
    });
    await trackRepositoryRead(Stage, this.db);
    const [row] = await this.db
      .select(getTableColumns(Table))
      .from(Table)
      .innerJoin(Stage, eq(Stage.id, Table.stageId))
      .where(
        and(
          eq(Table.taskId, taskId),
          ne(Table.variant, "history"),
          eq(Stage.key, key),
        ),
      );
    return row;
  }

  async stageStates(taskId: string) {
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "taskId", method: "eq", value: taskId }],
    });
    await trackRepositoryRead(Stage, this.db);
    return this.db
      .select({
        key: Stage.key,
        variant: Table.variant,
      })
      .from(Table)
      .innerJoin(Stage, eq(Stage.id, Table.stageId))
      .where(and(eq(Table.taskId, taskId), ne(Table.variant, "history")));
  }

  async addStageStates(rows: (typeof Table.$inferInsert)[]) {
    if (rows.length) {
      await this.db
        .insert(Table)
        .values(rows)
        .onConflictDoNothing({
          target: [Table.taskId, Table.stageId],
          where: sql`${Table.variant} <> 'history'`,
        });
    }
  }

  async setStageState(
    taskId: string,
    key: string,
    variant: Exclude<typeof Table.$inferSelect.variant, "history">,
    revision: number,
    assignmentRevision: number,
  ) {
    const [row] = await this.db
      .update(Table)
      .set({ variant, revision, assignmentRevision })
      .where(
        and(
          eq(Table.taskId, taskId),
          inArray(
            Table.stageId,
            this.db
              .select({ id: Stage.id })
              .from(Stage)
              .where(eq(Stage.key, key)),
          ),
          ne(Table.variant, "history"),
        ),
      )
      .returning({ id: Table.id });
    if (!row) {
      throw new Error("Consistency error. Stage has no state for this task");
    }
  }

  async setPending(id: string, pending: boolean) {
    await this.db
      .update(Table)
      .set({ pending, queuedAt: sql`coalesce(${Table.queuedAt},now())` })
      .where(
        and(eq(Table.id, id), pending ? isNull(Table.queuedAt) : undefined),
      );
  }

  async withPendingEvent(id: string, operation: () => Promise<boolean>) {
    return withConsistencyTransaction(this.db, async () => {
      const [event] = await this.db
        .select({ id: Table.id })
        .from(Table)
        .where(and(eq(Table.id, id), eq(Table.pending, true)))
        .for("update");
      return event ? operation() : false;
    });
  }

  async finishPending(
    id: string,
    onFinish: () => Promise<void>,
    beforeFinish?: (event: typeof Table.$inferSelect) => Promise<boolean>,
  ) {
    return withConsistencyTransaction(this.db, async () => {
      if (beforeFinish) {
        const task = this.db
          .select({ id: Table.taskId })
          .from(Table)
          .where(eq(Table.id, id));
        await this.db
          .select({ id: Task.id })
          .from(Task)
          .where(inArray(Task.id, task))
          .for("update");
        const [event] = await this.db
          .select()
          .from(Table)
          .where(and(eq(Table.id, id), eq(Table.pending, true)))
          .for("update");
        if (!event) {
          return true;
        }
        if (!(await beforeFinish(event))) {
          return false;
        }
      }
      const [event] = await this.db
        .update(Table)
        .set({ pending: false })
        .where(and(eq(Table.id, id), eq(Table.pending, true)))
        .returning({ id: Table.id });
      if (event) {
        await onFinish();
      }
      return true;
    });
  }

  private workRequestRevision() {
    return sql<number>`case when ${Table.kind} = 'customer-work-resumed'
      then (${Table.detail}->>'sourceRevision')::integer
      else (${Table.detail}->>'workRequestRevision')::integer
    end`;
  }

  private workRequestMatches(taskId: string, requestId: string) {
    const request = alias(Table, "work_request_origin");
    const revision = this.db
      .select({ revision: request.revision })
      .from(request)
      .where(
        and(
          eq(request.id, requestId),
          eq(request.taskId, taskId),
          eq(request.variant, "history"),
          lt(request.revision, Table.revision),
        ),
      );
    return and(
      eq(Table.variant, "history"),
      inArray(this.workRequestRevision(), revision),
    );
  }

  async hasOtherPendingWork(
    taskId: string,
    requestId: string,
    eventId: string,
  ) {
    const [event] = await this.db
      .select({ id: Table.id })
      .from(Table)
      .where(
        and(
          eq(Table.taskId, taskId),
          eq(Table.pending, true),
          ne(Table.id, eventId),
          or(
            eq(Table.id, requestId),
            this.workRequestMatches(taskId, requestId),
          ),
        ),
      )
      .limit(1);
    return Boolean(event);
  }

  async completeWorkReply(eventId: string) {
    await this.db
      .update(Table)
      .set({
        detail: sql`jsonb_set(${Table.detail}, '{workReplyCompleted}', 'true'::jsonb)`,
      })
      .where(eq(Table.id, eventId));
  }

  async hasCompletedWorkReply(taskId: string, requestId: string) {
    const [event] = await this.db
      .select({ id: Table.id })
      .from(Table)
      .where(
        and(
          eq(Table.taskId, taskId),
          or(
            eq(Table.id, requestId),
            this.workRequestMatches(taskId, requestId),
          ),
          sql`${Table.detail}->>'workReplyCompleted' = 'true'`,
        ),
      )
      .limit(1);
    return Boolean(event);
  }

  async cancelPendingWorkChecks(
    taskId: string,
    requestId: string,
    eventId: string,
  ) {
    await this.db
      .update(Table)
      .set({ pending: false })
      .where(
        and(
          eq(Table.taskId, taskId),
          eq(Table.pending, true),
          eq(Table.kind, "stage-check"),
          ne(Table.id, eventId),
          this.workRequestMatches(taskId, requestId),
        ),
      );
  }

  async retryPreparation(id: string, failures: number, delayMs: number) {
    // Multiple workers can observe the same failure. Only one schedules the next try.
    const [event] = await this.db
      .update(Table)
      .set({
        detail: sql`jsonb_set(${Table.detail}, '{preparationFailures}', to_jsonb(${failures + 1}::integer))`,
        queuedAt: sql`clock_timestamp() + ${delayMs} * interval '1 millisecond'`,
      })
      .where(
        and(
          eq(Table.id, id),
          eq(Table.pending, true),
          eq(
            sql`coalesce((${Table.detail}->>'preparationFailures')::integer, 0)`,
            failures,
          ),
        ),
      )
      .returning({ id: Table.id });
    return Boolean(event);
  }

  async defer(id: string) {
    await this.db
      .update(Table)
      .set({ queuedAt: new Date() })
      .where(and(eq(Table.id, id), eq(Table.pending, true)));
  }

  async pendingEvents(limit: number, taskId?: string) {
    const earlier = alias(Table, "earlier_pending_stage");
    const earlierPending = this.db
      .select({ id: earlier.id })
      .from(earlier)
      .where(
        and(
          eq(earlier.pending, true),
          eq(earlier.taskId, Table.taskId),
          eq(earlier.assignmentRevision, Table.assignmentRevision),
          lt(earlier.revision, Table.revision),
        ),
      );
    return this.db
      .select(getTableColumns(Table))
      .from(Table)
      .innerJoin(Task, eq(Task.id, Table.taskId))
      .where(
        and(
          eq(Table.pending, true),
          notExists(earlierPending),
          sql`(${Table.detail}->>'preparationFailures' is null or ${Table.queuedAt} <= clock_timestamp())`,
          taskId
            ? and(
                eq(Task.id, taskId),
                eq(Task.assignmentRevision, Table.assignmentRevision),
              )
            : undefined,
        ),
      )
      .orderBy(asc(Table.queuedAt), asc(Table.id))
      .limit(limit);
  }

  async forMessageEvents(taskId: string | undefined, eventIds: string[]) {
    if (!eventIds.length) {
      return [];
    }
    await trackRepositoryRead(Table, this.db);
    return this.db
      .select()
      .from(Table)
      .where(
        and(
          taskId ? eq(Table.taskId, taskId) : undefined,
          inArray(Table.id, eventIds),
          inArray(Table.kind, [
            "customer-message",
            "staff-message",
            "customer-work-resumed",
          ]),
        ),
      )
      .orderBy(desc(Table.revision), desc(Table.id));
  }

  async page(taskId: string, { cursor, limit = 50 }: IPageInput) {
    const predicates = [
      eq(Table.taskId, taskId),
      eq(Table.variant, "history"),
      ne(Table.kind, "stage-state"),
    ];
    if (cursor) {
      const revision = Number(cursor);
      if (
        !/^[1-9]\d*$/.test(cursor) ||
        !Number.isSafeInteger(revision) ||
        revision > 2_147_483_647
      ) {
        throw new Error("Validation error. Invalid history cursor");
      }
      predicates.push(lt(Table.revision, revision));
    }
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "taskId", method: "eq", value: taskId }],
    });
    const rows = await this.db
      .select()
      .from(Table)
      .where(and(...predicates))
      .orderBy(desc(Table.revision))
      .limit(limit + 1);
    const items = rows
      .slice(0, limit)
      .map(({ operationDigest, ...event }) => event);
    const last = items.at(-1);
    let nextCursor: string | null = null;
    if (last && rows.length > limit) {
      nextCursor = String(last.revision);
    }

    return { items, nextCursor };
  }

  async qualifyingEvidence(
    taskId: string,
    fromRevision: number,
    kinds: TEvidenceKind[],
  ) {
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "taskId", method: "eq", value: taskId }],
    });
    const rows = await this.db
      .select({ id: Table.id, detail: Table.detail })
      .from(Table)
      .where(
        and(
          eq(Table.taskId, taskId),
          gte(Table.revision, fromRevision),
          eq(Table.kind, "evidence-recorded"),
          inArray(sql`${Table.detail} -> 'evidence' ->> 'kind'`, kinds),
        ),
      )
      .orderBy(desc(Table.revision))
      .limit(1);
    return rows.at(0);
  }

  async visitedStageIds(taskId: string, revision: number) {
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "taskId", method: "eq", value: taskId }],
    });
    await trackRepositoryRead(Stage, this.db);
    const visits = await this.db
      .selectDistinct({ stageId: Stage.key })
      .from(Table)
      .innerJoin(Stage, eq(Stage.id, Table.stageId))
      .where(
        and(
          eq(Table.taskId, taskId),
          lte(Table.revision, revision),
          or(
            eq(Table.variant, "history"),
            inArray(Table.variant, ["current", "completed", "closed"]),
          ),
        ),
      );
    return visits.map(({ stageId }) => stageId);
  }
}
