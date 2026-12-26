import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { and, eq, exists, inArray, notExists, or, sql } from "drizzle-orm";
import {
  activeRecord,
  consistencyContext,
  DatabaseRepository,
  trackRepositoryRead,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { alias, QueryBuilder } from "drizzle-orm/pg-core";
import { Table as TaskStage } from "@sps/crm/relations/tasks-to-stages/backend/repository/database";
import { Table as Origin } from "@sps/rbac/relations/executions-to-crm-module-tasks-to-stages/backend/repository/database";
import { Table } from "@sps/rbac/relations/executions-to-social-module-messages/backend/repository/database";

// A stage-output check reads the generated reply as its input and retains the
// buyer's original message as origin-input. Technical executions retain an
// event link, even when their prompt includes a Social message.
export function executionsForMessage(messageId: string) {
  const input = alias(Table, "source_message_input");
  const original = alias(Table, "source_message_origin");
  const event = alias(Origin, "source_technical_event");
  const query = new QueryBuilder();
  return query
    .select({ executionId: input.executionId })
    .from(input)
    .where(
      and(
        activeRecord(input),
        eq(input.socialModuleMessageId, messageId),
        or(
          eq(input.variant, "origin-input"),
          and(
            eq(input.variant, "input"),
            notExists(
              query
                .select({ id: original.id })
                .from(original)
                .where(
                  and(
                    activeRecord(original),
                    eq(original.executionId, input.executionId),
                    eq(original.variant, "origin-input"),
                  ),
                ),
            ),
          ),
        ),
        notExists(
          query
            .select({ id: event.id })
            .from(event)
            .where(
              and(
                activeRecord(event),
                eq(event.executionId, input.executionId),
                eq(event.variant, "event"),
              ),
            ),
        ),
      ),
    );
}

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async forSource(messageId: string) {
    await Promise.all([
      trackRepositoryRead(Table, this.db),
      trackRepositoryRead(Origin, this.db),
    ]);
    const source = executionsForMessage(messageId).as("source_executions");
    return this.db
      .selectDistinct({ executionId: source.executionId })
      .from(source);
  }

  async hasPublishedOutput(eventId: string, taskId?: string) {
    if (taskId) await trackRepositoryRead(TaskStage, this.db);
    await Promise.all([
      trackRepositoryRead(Table, this.db),
      trackRepositoryRead(Origin, this.db),
    ]);
    const stage = alias(Origin, "published_execution_stage");
    const scoped =
      taskId &&
      this.db
        .select({ id: stage.id })
        .from(stage)
        .innerJoin(
          TaskStage,
          and(
            activeRecord(TaskStage),
            eq(TaskStage.id, stage.crmModuleTaskStageId),
          ),
        )
        .where(
          and(
            activeRecord(stage),
            eq(stage.executionId, Table.executionId),
            eq(stage.variant, "origin-stage"),
            eq(TaskStage.taskId, taskId),
          ),
        );
    const [published] = await this.db
      .select({ id: Table.id })
      .from(Table)
      .leftJoin(
        Origin,
        and(
          activeRecord(Origin),
          eq(Origin.executionId, Table.executionId),
          eq(Origin.variant, "event"),
        ),
      )
      .where(
        and(
          activeRecord(Table),
          or(
            eq(Origin.crmModuleTaskStageId, eventId),
            inArray(Table.executionId, executionsForMessage(eventId)),
          ),
          eq(Table.variant, "output"),
          scoped ? exists(scoped) : undefined,
        ),
      )
      .limit(1);
    return Boolean(published);
  }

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
