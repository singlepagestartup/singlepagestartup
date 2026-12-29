import type { Subquery } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  activeRecord,
  DatabaseRepository,
  type IReadProjection,
  trackRepositoryRead,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import {
  type SQL,
  and,
  asc,
  notInArray,
  notExists,
  or,
  ne,
  isNull,
  desc,
  eq,
  gte,
  getTableColumns,
  inArray,
  lt,
  sql,
} from "drizzle-orm";
import { Table } from "@sps/crm/relations/tasks-to-stages/backend/repository/database";
import type {
  IPageInput,
  TEvidenceKind,
} from "@sps/crm/models/funnel/sdk/model";

import { alias } from "drizzle-orm/pg-core";
@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async rebindOpenStageStates(
    linked: Subquery & {
      taskId: AnyPgColumn;
      stageId: AnyPgColumn;
      key: AnyPgColumn;
    },
  ) {
    await this.db
      .update(Table)
      .set({ stageId: linked.stageId })
      .from(linked)
      .where(
        and(
          activeRecord(Table),
          this.writeScope,
          ne(Table.variant, "history"),
          eq(Table.taskId, linked.taskId),
          ne(Table.stageId, linked.stageId),
          eq(sql`${Table.detail}->>'stageId'`, linked.key),
        ),
      );
  }

  assignmentReferences(alias: string) {
    return this.scopedProjection(
      alias,
      undefined,
      true,
      null,
    ) as unknown as IReadProjection<typeof Table.$inferSelect>;
  }

  transaction<T>(operation: () => Promise<T>) {
    return withConsistencyTransaction(this.db, operation);
  }

  async appendHistory(data: typeof Table.$inferInsert) {
    const [row] = await this.db
      .insert(Table)
      .values({
        ...data,
        // Earlier writes from the same transaction can already be visible in the chat.
        createdAt: data.createdAt ?? sql`clock_timestamp()`,
      })
      .returning();
    return row;
  }

  async eventRevision(taskId: string, id: string, beforeRevision: number) {
    await this.trackRead({ and: [{ column: "id", method: "eq", value: id }] });
    const [row] = await this.db
      .select({ revision: Table.revision })
      .from(Table)
      .where(
        and(
          activeRecord(Table),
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

  async addStageStates(rows: (typeof Table.$inferInsert)[]) {
    if (rows.length) {
      await this.db
        .insert(Table)
        .values(rows)
        .onConflictDoNothing({
          target: [Table.taskId, Table.stageId],
          where: and(activeRecord(Table), sql`${Table.variant} <> 'history'`),
        });
    }
  }

  async setStageState(
    taskId: string,
    activeStages: SQL,
    variant: Exclude<typeof Table.$inferSelect.variant, "history">,
    revision: number,
    assignmentRevision: number,
  ) {
    const [row] = await this.db
      .update(Table)
      .set({ variant, revision, assignmentRevision })
      .where(
        and(
          activeRecord(Table),
          eq(Table.taskId, taskId),
          inArray(Table.stageId, activeStages),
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
        and(
          activeRecord(Table),
          eq(Table.id, id),
          notInArray(Table.kind, ["customer-message", "staff-message"]),
          pending ? isNull(Table.queuedAt) : undefined,
        ),
      );
  }

  async withPendingEvent(id: string, operation: () => Promise<boolean>) {
    return withConsistencyTransaction(this.db, async () => {
      await this.trackRead({
        and: [{ column: "id", method: "eq", value: id }],
      });
      const [event] = await this.db
        .select({ id: Table.id })
        .from(Table)
        .where(
          and(activeRecord(Table), eq(Table.id, id), eq(Table.pending, true)),
        )
        .for("update");
      return event ? operation() : false;
    });
  }

  async lockPending(id: string) {
    await this.trackRead({ and: [{ column: "id", method: "eq", value: id }] });

    const [event] = await this.db
      .select()
      .from(Table)
      .where(
        and(activeRecord(Table), eq(Table.id, id), eq(Table.pending, true)),
      )
      .for("update");
    return event;
  }

  async clearPending(id: string) {
    const [event] = await this.db
      .update(Table)
      .set({ pending: false })
      .where(
        and(activeRecord(Table), eq(Table.id, id), eq(Table.pending, true)),
      )
      .returning({ id: Table.id });
    return event;
  }
  private workRequestMatches(taskId: string, requestId: string) {
    return and(
      eq(Table.taskId, taskId),
      eq(Table.variant, "history"),
      eq(sql<string>`${Table.detail}->>'workRequestEventId'`, requestId),
    );
  }

  async hasOtherPendingWork(
    taskId: string,
    requestId: string,
    eventId: string,
  ) {
    await this.trackRead({
      and: [{ column: "taskId", method: "eq", value: taskId }],
    });
    const [event] = await this.db
      .select({ id: Table.id })
      .from(Table)
      .where(
        and(
          activeRecord(Table),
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
      .where(and(activeRecord(Table), eq(Table.id, eventId)));
  }

  async hasCompletedWorkReply(taskId: string, requestId: string) {
    await this.trackRead({
      and: [{ column: "taskId", method: "eq", value: taskId }],
    });
    const [event] = await this.db
      .select({ id: Table.id })
      .from(Table)
      .where(
        and(
          activeRecord(Table),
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
          activeRecord(Table),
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
          activeRecord(Table),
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
      .where(
        and(activeRecord(Table), eq(Table.id, id), eq(Table.pending, true)),
      );
  }

  async hasEarlierStageWork(taskId: string, revision: number) {
    await this.trackRead({
      and: [{ column: "taskId", method: "eq", value: taskId }],
    });
    const [earlier] = await this.db
      .select({ id: Table.id })
      .from(Table)
      .where(
        and(
          activeRecord(Table),
          eq(Table.taskId, taskId),
          eq(Table.pending, true),
          lt(Table.revision, revision),
        ),
      )
      .limit(1);
    return Boolean(earlier);
  }

  async pendingEvents(limit: number, taskId?: string) {
    await this.trackRead(
      taskId
        ? { and: [{ column: "taskId", method: "eq", value: taskId }] }
        : undefined,
    );
    const earlier = alias(Table, "earlier_pending_stage");
    const earlierPending = this.db
      .select({ id: earlier.id })
      .from(earlier)
      .where(
        and(
          activeRecord(earlier),
          eq(earlier.pending, true),
          eq(earlier.taskId, Table.taskId),
          lt(earlier.revision, Table.revision),
        ),
      );
    return this.db
      .select(getTableColumns(Table))
      .from(Table)
      .where(
        and(
          activeRecord(Table),
          eq(Table.pending, true),
          notExists(earlierPending),
          sql`(${Table.detail}->>'preparationFailures' is null or ${Table.queuedAt} <= clock_timestamp())`,
          taskId ? eq(Table.taskId, taskId) : undefined,
        ),
      )
      .orderBy(asc(Table.queuedAt), asc(Table.id))
      .limit(limit);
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
      .where(and(activeRecord(Table), ...predicates))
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
          activeRecord(Table),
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
}
