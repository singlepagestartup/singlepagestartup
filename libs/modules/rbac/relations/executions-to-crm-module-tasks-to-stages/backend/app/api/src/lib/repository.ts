import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  and,
  asc,
  eq,
  exists,
  inArray,
  isNull,
  like,
  or,
  sql,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import {
  activeRecord,
  consistencyContext,
  DatabaseRepository,
  trackRepositoryRead,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { Table as TaskStage } from "@sps/crm/relations/tasks-to-stages/backend/repository/database/src/lib/schema";
import { executionsForMessage } from "@sps/rbac/relations/executions-to-social-module-messages/backend/app/api/src/lib/repository";
import { Table as MessageLink } from "@sps/rbac/relations/executions-to-social-module-messages/backend/repository/database";
import { Table as SubjectProfile } from "@sps/rbac/relations/subjects-to-social-module-profiles/backend/repository/database";
import { Table as Read } from "@sps/social/relations/profiles-to-messages/backend/repository/database";
import { Table as Participant } from "@sps/rbac/relations/subjects-to-executions/backend/repository/database";
import { Table as Execution } from "@sps/rbac/models/execution/backend/repository/database";
import { Table } from "@sps/rbac/relations/executions-to-crm-module-tasks-to-stages/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  private deliveredDecision() {
    const destination = alias(Table, "completed_decision_destination");
    return and(
      or(
        eq(Execution.stepKey, "stage-check"),
        like(Execution.stepKey, "stage-entry:%:stage-check"),
      ),
      exists(
        this.db
          .select({ id: destination.id })
          .from(destination)
          .where(
            and(
              activeRecord(destination),
              eq(destination.executionId, Execution.id),
              eq(destination.variant, "stage"),
              isNull(destination.appliedRevision),
            ),
          ),
      ),
    );
  }

  private replyStep() {
    return or(
      eq(Execution.stepKey, "reply"),
      like(Execution.stepKey, "stage-entry:%:reply"),
    );
  }

  private terminalMessageWork(messageId: string) {
    return this.db
      .select({ id: Execution.id })
      .from(Execution)
      .where(
        and(
          activeRecord(Execution),
          inArray(Execution.id, executionsForMessage(messageId)),
          or(
            inArray(Execution.state, ["stale", "failed"]),
            and(
              eq(Execution.state, "delivered"),
              or(this.replyStep(), this.deliveredDecision()),
            ),
          ),
        ),
      )
      .limit(1);
  }

  async hasTerminalMessageWork(messageId: string) {
    await Promise.all([
      trackRepositoryRead(Table, this.db),
      trackRepositoryRead(Execution, this.db),
    ]);
    await trackRepositoryRead(MessageLink, this.db);
    const [terminal] = await this.terminalMessageWork(messageId);
    return Boolean(terminal);
  }

  async hasReadCompletedWork(taskId: string, messageId: string) {
    await Promise.all([
      trackRepositoryRead(Execution, this.db),
      trackRepositoryRead(Table, this.db),
      trackRepositoryRead(TaskStage, this.db),
      trackRepositoryRead(MessageLink, this.db),
      trackRepositoryRead(Participant, this.db),
      trackRepositoryRead(SubjectProfile, this.db),
      trackRepositoryRead(Read, this.db),
    ]);
    // The original executor must have read this input. A reply also needs a
    // persisted output. A Decision must have applied its final destination.
    const realOutput = this.db
      .select({ id: MessageLink.id })
      .from(MessageLink)
      .where(
        and(
          activeRecord(MessageLink),
          eq(MessageLink.executionId, Execution.id),
          eq(MessageLink.variant, "output"),
        ),
      );
    const [completed] = await this.db
      .select({ id: Execution.id })
      .from(Execution)
      .innerJoin(
        Table,
        and(
          activeRecord(Table),
          eq(Table.executionId, Execution.id),
          eq(Table.variant, "origin-stage"),
        ),
      )
      .innerJoin(
        TaskStage,
        and(
          activeRecord(TaskStage),
          eq(TaskStage.id, Table.crmModuleTaskStageId),
        ),
      )
      .innerJoin(
        Participant,
        and(
          activeRecord(Participant),
          eq(Participant.executionId, Execution.id),
          eq(Participant.variant, "executor"),
          eq(Participant.origin, true),
        ),
      )
      .innerJoin(
        SubjectProfile,
        and(
          activeRecord(SubjectProfile),
          eq(SubjectProfile.subjectId, Participant.subjectId),
        ),
      )
      .innerJoin(
        Read,
        and(
          activeRecord(Read),
          eq(Read.profileId, SubjectProfile.socialModuleProfileId),
          eq(Read.messageId, messageId),
          eq(Read.variant, "read"),
        ),
      )
      .where(
        and(
          activeRecord(Execution),
          eq(TaskStage.taskId, taskId),
          inArray(Execution.id, executionsForMessage(messageId)),
          eq(Execution.state, "delivered"),
          or(
            and(this.replyStep(), exists(realOutput)),
            this.deliveredDecision(),
          ),
        ),
      )
      .limit(1);
    return Boolean(completed);
  }

  async acceptedWork(input: {
    taskId: string;
    eventId: string;
    eventKind: "customer-message" | "stage-entry" | "customer-work-resumed";
    messageId?: string;
    stageStateId: string;
    stageRevision: number;
    customerId: string;
    assigneeId: string;
    assignmentRevision: number;
    publicationId: string;
  }) {
    await Promise.all([
      trackRepositoryRead(Table, this.db),
      trackRepositoryRead(Execution, this.db),
      trackRepositoryRead(Participant, this.db),
      trackRepositoryRead(TaskStage, this.db),
    ]);
    if (input.eventKind === "customer-message" && !input.messageId) {
      return false;
    }
    await trackRepositoryRead(MessageLink, this.db);
    const stage = alias(Table, "accepted_execution_stage");
    const requester = alias(Participant, "accepted_requester");
    const executor = alias(Participant, "accepted_executor");
    const origin = this.db
      .select({ id: Table.id })
      .from(Table)
      .innerJoin(
        TaskStage,
        and(
          activeRecord(TaskStage),
          eq(TaskStage.id, Table.crmModuleTaskStageId),
        ),
      )
      .where(
        and(
          activeRecord(Table),
          eq(Table.executionId, Execution.id),
          eq(Table.variant, "event"),
          eq(TaskStage.id, input.eventId),
          eq(TaskStage.taskId, input.taskId),
          eq(TaskStage.kind, input.eventKind),
          eq(TaskStage.pending, true),
          eq(TaskStage.assignmentRevision, input.assignmentRevision),
        ),
      );
    const [accepted] = await this.db
      .select({ id: Execution.id })
      .from(Execution)
      .innerJoin(
        stage,
        and(activeRecord(stage), eq(stage.executionId, Execution.id)),
      )
      .innerJoin(
        TaskStage,
        and(
          activeRecord(TaskStage),
          eq(TaskStage.id, stage.crmModuleTaskStageId),
        ),
      )
      .innerJoin(
        requester,
        and(activeRecord(requester), eq(requester.executionId, Execution.id)),
      )
      .innerJoin(
        executor,
        and(activeRecord(executor), eq(executor.executionId, Execution.id)),
      )
      .where(
        and(
          activeRecord(Execution),
          eq(TaskStage.taskId, input.taskId),
          input.eventKind === "customer-message"
            ? inArray(Execution.id, executionsForMessage(input.messageId!))
            : exists(origin),
          eq(Execution.assignmentRevision, input.assignmentRevision),
          eq(Execution.publicationId, input.publicationId),
          inArray(Execution.state, [
            "dispatching",
            "received",
            "settled",
            "delivered",
            "unknown",
            "reserved",
          ]),
          eq(requester.variant, "requester"),
          eq(requester.origin, true),
          // A verified Social input can also have a store employee as its requester.
          input.eventKind === "customer-message"
            ? undefined
            : eq(requester.subjectId, input.customerId),
          eq(executor.variant, "executor"),
          eq(executor.subjectId, input.assigneeId),
          eq(executor.origin, true),
          eq(stage.crmModuleTaskStageId, input.stageStateId),
          or(
            eq(stage.variant, "origin-stage"),
            and(
              eq(stage.variant, "stage"),
              eq(stage.appliedRevision, input.stageRevision),
            ),
          ),
        ),
      )
      .limit(1);
    return Boolean(accepted);
  }

  async pendingStageEntries(input: {
    limit: number;
    taskId?: string;
    eventId: string;
  }) {
    const originLink = alias(Table, "stage_decision_origin");
    const origin = alias(TaskStage, "pending_stage_decision");
    await trackRepositoryRead(Table, this.db);
    await trackRepositoryRead(TaskStage, this.db);
    await trackRepositoryRead(Execution, this.db);
    await Promise.all([
      trackRepositoryRead(MessageLink, this.db),
      trackRepositoryRead(Participant, this.db),
    ]);
    return this.db
      .select({
        eventId: sql<string>`${input.eventId}::uuid`,
        assigneeId: Participant.subjectId,
        assignmentRevision: Execution.assignmentRevision,
        decisionExecutionId: Execution.id,
        stageStateId: TaskStage.id,
        stageRevision: TaskStage.revision,
        taskId: TaskStage.taskId,
      })
      .from(Table)
      .innerJoin(
        TaskStage,
        and(
          activeRecord(TaskStage),
          eq(TaskStage.id, Table.crmModuleTaskStageId),
        ),
      )
      .innerJoin(
        Execution,
        and(activeRecord(Execution), eq(Execution.id, Table.executionId)),
      )
      .innerJoin(
        Participant,
        and(
          activeRecord(Participant),
          eq(Participant.executionId, Execution.id),
          eq(Participant.variant, "executor"),
          eq(Participant.origin, true),
        ),
      )
      .leftJoin(
        originLink,
        and(
          activeRecord(originLink),
          eq(originLink.executionId, Execution.id),
          eq(originLink.variant, "event"),
        ),
      )
      .leftJoin(
        origin,
        and(
          activeRecord(origin),
          eq(origin.id, originLink.crmModuleTaskStageId),
          eq(origin.taskId, TaskStage.taskId),
        ),
      )
      .where(
        and(
          activeRecord(Table),
          eq(Table.variant, "stage"),
          eq(TaskStage.variant, "current"),
          eq(Table.appliedRevision, TaskStage.revision),
          or(
            eq(Execution.stepKey, "stage-check"),
            like(Execution.stepKey, "stage-entry:%:stage-check"),
          ),
          eq(Execution.state, "delivered"),
          input.taskId ? eq(TaskStage.taskId, input.taskId) : undefined,
          or(
            eq(origin.id, input.eventId),
            inArray(Execution.id, executionsForMessage(input.eventId)),
          ),
        ),
      )
      .orderBy(asc(Execution.createdAt))
      .limit(input.limit);
  }

  async proposalSelections(executionIds: string[], approvalId?: string) {
    if (!executionIds.length) {
      return [];
    }
    await trackRepositoryRead(Execution, this.db, {
      and: [{ column: "id", method: "inArray", value: executionIds }],
    });
    if (approvalId) {
      await Promise.all([
        trackRepositoryRead(Table, this.db),
        trackRepositoryRead(TaskStage, this.db),
      ]);
    }
    const approval = alias(TaskStage, "cart_approval");
    const sameTask =
      approvalId &&
      this.db
        .select({ id: Table.id })
        .from(Table)
        .innerJoin(
          TaskStage,
          and(
            activeRecord(TaskStage),
            eq(TaskStage.id, Table.crmModuleTaskStageId),
          ),
        )
        .innerJoin(
          approval,
          and(activeRecord(approval), eq(approval.taskId, TaskStage.taskId)),
        )
        .where(
          and(
            activeRecord(Table),
            eq(Table.executionId, Execution.id),
            eq(Table.variant, "origin-stage"),
            eq(approval.id, approvalId),
            eq(approval.kind, "customer-cart-approved"),
          ),
        );
    return this.db
      .select({ executionId: Execution.id, result: Execution.result })
      .from(Execution)
      .where(
        and(
          activeRecord(Execution),
          inArray(Execution.id, executionIds),
          sameTask ? exists(sameTask) : undefined,
          eq(Execution.state, "delivered"),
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
      .where(and(activeRecord(TaskStage), inArray(TaskStage.id, ids)));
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
