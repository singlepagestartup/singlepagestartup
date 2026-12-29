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
import { createModules } from "@sps/rbac/backend/app/api/src/lib/modules";
import { createService as createMessageLinks } from "@sps/rbac/relations/executions-to-social-module-messages/backend/app/api/src/lib/bootstrap";
import { createService as createSubjectProfiles } from "@sps/rbac/relations/subjects-to-social-module-profiles/backend/app/api/src/lib/bootstrap";
import { createService as createParticipants } from "@sps/rbac/relations/subjects-to-executions/backend/app/api/src/lib/bootstrap";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService, type IReadProjection } from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/relations/executions-to-crm-module-tasks-to-stages/backend/repository/database";

import type {
  ITaskEventReferenceInput,
  ITaskEventReferenceValues,
} from "@sps/ecommerce/relations/orders-to-crm-module-tasks-to-stages/sdk/model/src/lib/workflow";
import { customerWorkCartSelectionSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Repository } from "../../repository";

type ExecutionRecords = IReadProjection<
  import("@sps/rbac/models/execution/sdk/model").IModel
>["records"];

@injectable()
@injectFromBase()
export class Service extends CRUDService<typeof Table.$inferSelect> {
  async hasExecutionHistory(id: string): Promise<boolean> {
    const history = this.selectProjection("execution_history", undefined, true);
    await history.track({
      and: [{ column: "executionId", method: "eq", value: id }],
    });
    const [row] = await this.readQueries
      .select({ id: history.records.id })
      .from(history.records)
      .where(eq(history.records.executionId, id))
      .limit(1);
    return Boolean(row);
  }

  declare repository: Repository;
  private get taskStages() {
    return this.appAssembly.getOrCreate(createModules).crm.tasksToStages;
  }
  private get messageLinks() {
    return createMessageLinks(this.appAssembly);
  }
  private async executionProjection(
    alias: string,
  ): Promise<
    IReadProjection<import("@sps/rbac/models/execution/sdk/model").IModel>
  > {
    const { createService } =
      await import("@sps/rbac/models/execution/backend/app/api/src/lib/bootstrap");
    return createService(this.appAssembly).readProjection(alias);
  }
  private async deliveredDecision(Execution: ExecutionRecords) {
    const destinationSource = this.readProjection(
      "completed_decision_destination",
    );
    await destinationSource.track();
    const destination = destinationSource.records;
    return and(
      or(
        eq(Execution.stepKey, "stage-check"),
        like(Execution.stepKey, "stage-entry:%:stage-check"),
      ),
      exists(
        this.readQueries
          .select({ id: destination.id })
          .from(destination)
          .where(
            and(
              eq(destination.executionId, Execution.id),
              eq(destination.variant, "stage"),
              isNull(destination.appliedRevision),
            ),
          ),
      ),
    );
  }

  private replyStep(Execution: ExecutionRecords) {
    return or(
      eq(Execution.stepKey, "reply"),
      like(Execution.stepKey, "stage-entry:%:reply"),
    );
  }

  async hasTerminalMessageWork(messageId: string) {
    const execution = await this.executionProjection("terminal_execution");
    const Execution = execution.records;
    await execution.track();
    const source = await this.messageLinks.executionsForMessage(messageId);
    const decision = await this.deliveredDecision(Execution);
    const [terminal] = await this.readQueries
      .select({ id: Execution.id })
      .from(Execution)
      .where(
        and(
          inArray(Execution.id, source.query),
          or(
            inArray(Execution.state, ["stale", "failed"]),
            and(
              eq(Execution.state, "delivered"),
              or(this.replyStep(Execution), decision),
            ),
          ),
        ),
      )
      .limit(1);
    return Boolean(terminal);
  }

  async hasReadCompletedWork(taskId: string, messageId: string) {
    const TableSource = this.readProjection("stage_table");
    const Table = TableSource.records;
    const ExecutionSource = await this.executionProjection("stage_execution");
    const Execution = ExecutionSource.records;
    const TaskStageSource = this.taskStages.readProjection("stage_taskstage");
    const TaskStage = TaskStageSource.records;
    const messageLinkSource = this.messageLinks.readProjection("stage_output");
    await messageLinkSource.track();
    const MessageLink = messageLinkSource.records;
    const ParticipantSource = createParticipants(
      this.appAssembly,
    ).readProjection("stage_participant");
    const Participant = ParticipantSource.records;
    const SubjectProfileSource = createSubjectProfiles(
      this.appAssembly,
    ).readProjection("stage_subjectprofile");
    const SubjectProfile = SubjectProfileSource.records;
    const ReadSource = this.appAssembly
      .getOrCreate(createModules)
      .social.profilesToMessages.readProjection("stage_read");
    const Read = ReadSource.records;
    const source = await this.messageLinks.executionsForMessage(messageId);
    await Promise.all([
      ExecutionSource.track(),
      TableSource.track(),
      TaskStageSource.track(),
      ParticipantSource.track(),
      SubjectProfileSource.track(),
      ReadSource.track(),
    ]);
    // The original executor must have read this input. A reply also needs a
    // persisted output. A Decision must have applied its final destination.
    const realOutput = this.readQueries
      .select({ id: MessageLink.id })
      .from(MessageLink)
      .where(
        and(
          eq(MessageLink.executionId, Execution.id),
          eq(MessageLink.variant, "output"),
        ),
      );
    const decision = await this.deliveredDecision(Execution);
    const [completed] = await this.readQueries
      .select({ id: Execution.id })
      .from(Execution)
      .innerJoin(
        Table,
        and(
          eq(Table.executionId, Execution.id),
          eq(Table.variant, "origin-stage"),
        ),
      )
      .innerJoin(TaskStage, and(eq(TaskStage.id, Table.crmModuleTaskStageId)))
      .innerJoin(
        Participant,
        and(
          eq(Participant.executionId, Execution.id),
          eq(Participant.variant, "executor"),
          eq(Participant.origin, true),
        ),
      )
      .innerJoin(
        SubjectProfile,
        and(eq(SubjectProfile.subjectId, Participant.subjectId)),
      )
      .innerJoin(
        Read,
        and(
          eq(Read.profileId, SubjectProfile.socialModuleProfileId),
          eq(Read.messageId, messageId),
          eq(Read.variant, "read"),
        ),
      )
      .where(
        and(
          eq(TaskStage.taskId, taskId),
          inArray(Execution.id, source.query),
          eq(Execution.state, "delivered"),
          or(and(this.replyStep(Execution), exists(realOutput)), decision),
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
    const TableSource = this.readProjection("stage_table");
    const Table = TableSource.records;
    const ExecutionSource = await this.executionProjection("stage_execution");
    const Execution = ExecutionSource.records;
    const TaskStageSource = this.taskStages.readProjection("stage_taskstage");
    const TaskStage = TaskStageSource.records;

    await Promise.all([
      TableSource.track(),
      ExecutionSource.track(),
      TaskStageSource.track(),
    ]);
    if (input.eventKind === "customer-message" && !input.messageId) {
      return false;
    }
    const source =
      input.eventKind === "customer-message" && input.messageId
        ? await this.messageLinks.executionsForMessage(input.messageId)
        : undefined;
    const stageSource = this.readProjection("accepted_execution_stage");
    await stageSource.track();
    const stage = stageSource.records;
    const requesterSource = createParticipants(this.appAssembly).readProjection(
      "accepted_requester",
    );
    await requesterSource.track();
    const requester = requesterSource.records;
    const executorSource = createParticipants(this.appAssembly).readProjection(
      "accepted_executor",
    );
    await executorSource.track();
    const executor = executorSource.records;
    const origin = this.readQueries
      .select({ id: Table.id })
      .from(Table)
      .innerJoin(TaskStage, and(eq(TaskStage.id, Table.crmModuleTaskStageId)))
      .where(
        and(
          eq(Table.executionId, Execution.id),
          eq(Table.variant, "event"),
          eq(TaskStage.id, input.eventId),
          eq(TaskStage.taskId, input.taskId),
          eq(TaskStage.kind, input.eventKind),
          eq(TaskStage.pending, true),
          eq(TaskStage.assignmentRevision, input.assignmentRevision),
        ),
      );
    const [accepted] = await this.readQueries
      .select({ id: Execution.id })
      .from(Execution)
      .innerJoin(stage, and(eq(stage.executionId, Execution.id)))
      .innerJoin(TaskStage, and(eq(TaskStage.id, stage.crmModuleTaskStageId)))
      .innerJoin(requester, and(eq(requester.executionId, Execution.id)))
      .innerJoin(executor, and(eq(executor.executionId, Execution.id)))
      .where(
        and(
          eq(TaskStage.taskId, input.taskId),
          source ? inArray(Execution.id, source.query) : exists(origin),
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
    const TableSource = this.readProjection("stage_table");
    const Table = TableSource.records;
    const ExecutionSource = await this.executionProjection("stage_execution");
    const Execution = ExecutionSource.records;
    const ParticipantSource = createParticipants(
      this.appAssembly,
    ).readProjection("stage_participant");
    const Participant = ParticipantSource.records;
    const TaskStageSource = this.taskStages.readProjection("stage_taskstage");
    const TaskStage = TaskStageSource.records;
    const source = await this.messageLinks.executionsForMessage(input.eventId);
    const originLinkSource = this.readProjection("stage_decision_origin");
    await originLinkSource.track();
    const originLink = originLinkSource.records;
    const originSource = this.taskStages.readProjection(
      "pending_stage_decision",
    );
    await originSource.track();
    const origin = originSource.records;
    await TableSource.track();
    await TaskStageSource.track();
    await ExecutionSource.track();
    await ParticipantSource.track();
    return this.readQueries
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
      .innerJoin(TaskStage, and(eq(TaskStage.id, Table.crmModuleTaskStageId)))
      .innerJoin(Execution, and(eq(Execution.id, Table.executionId)))
      .innerJoin(
        Participant,
        and(
          eq(Participant.executionId, Execution.id),
          eq(Participant.variant, "executor"),
          eq(Participant.origin, true),
        ),
      )
      .leftJoin(
        originLink,
        and(
          eq(originLink.executionId, Execution.id),
          eq(originLink.variant, "event"),
        ),
      )
      .leftJoin(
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
          input.taskId ? eq(TaskStage.taskId, input.taskId) : undefined,
          or(eq(origin.id, input.eventId), inArray(Execution.id, source.query)),
        ),
      )
      .orderBy(asc(Execution.createdAt))
      .limit(input.limit);
  }

  async proposalSelections(executionIds: string[], approvalId?: string) {
    const ExecutionSource = await this.executionProjection("stage_execution");
    const Execution = ExecutionSource.records;

    if (!executionIds.length) {
      return [];
    }
    await ExecutionSource.track({
      and: [{ column: "id", method: "inArray", value: executionIds }],
    });
    const TaskStageSource = this.taskStages.readProjection("proposal_stage");
    const TaskStage = TaskStageSource.records;
    const TableSource = this.readProjection("proposal_stage_links");
    const Table = TableSource.records;
    const approvalSource = this.taskStages.readProjection("cart_approval");
    if (approvalId)
      await approvalSource.track({
        and: [{ column: "id", method: "eq", value: approvalId }],
      });
    const approval = approvalSource.records;
    if (approvalId) {
      await Promise.all([TableSource.track(), TaskStageSource.track()]);
    }

    const sameTask =
      approvalId &&
      this.readQueries
        .select({ id: Table.id })
        .from(Table)
        .innerJoin(TaskStage, and(eq(TaskStage.id, Table.crmModuleTaskStageId)))
        .innerJoin(approval, and(eq(approval.taskId, TaskStage.taskId)))
        .where(
          and(
            eq(Table.executionId, Execution.id),
            eq(Table.variant, "origin-stage"),
            eq(approval.id, approvalId),
            eq(approval.kind, "customer-cart-approved"),
          ),
        );
    return this.readQueries
      .select({ executionId: Execution.id, result: Execution.result })
      .from(Execution)
      .where(
        and(
          inArray(Execution.id, executionIds),
          sameTask ? exists(sameTask) : undefined,
          eq(Execution.state, "delivered"),
        ),
      );
  }

  private async validateTaskStage(
    stageId: string,
    eventId?: string | null,
    appliedRevision?: number,
  ) {
    const ids = eventId ? [stageId, eventId] : [stageId];
    const TaskStageSource =
      this.taskStages.readProjection("linked_task_stages");
    const TaskStage = TaskStageSource.records;
    await TaskStageSource.track({
      and: [{ column: "id", method: "inArray", value: ids }],
    });
    const rows = await this.readQueries
      .select({
        id: TaskStage.id,
        taskId: TaskStage.taskId,
        variant: TaskStage.variant,
        revision: TaskStage.revision,
      })
      .from(TaskStage)
      .where(and(inArray(TaskStage.id, ids)));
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

  prepare(input: ITaskEventReferenceInput) {
    const selection = input.detail.cartSelection;
    const proposalId = selection?.proposalId;
    if (!selection || !proposalId) {
      return { data: input };
    }
    const { quoteVersion, amount } = selection;
    return {
      data: {
        ...input,
        detail: { ...input.detail, cartSelection: { quoteVersion, amount } },
      },
      attach: async (id: string) => {
        const [proposal] = await this.proposalSelections([proposalId], id);
        const proposed = customerWorkCartSelectionSchema.safeParse(
          proposal?.result?.cartSelection,
        );
        if (
          !proposed.success ||
          proposed.data.offerId !== selection.offerId ||
          proposed.data.currencyId !== selection.currencyId ||
          proposed.data.quantity !== selection.quantity
        ) {
          throw new Error(
            "Conflict error. The cart selection does not match the delivered proposal",
          );
        }
        await this.create({
          data: {
            executionId: proposalId,
            crmModuleTaskStageId: id,
            variant: "cart-proposal",
          },
        });
      },
    };
  }

  async read(eventIds: string[]) {
    const result = new Map<string, ITaskEventReferenceValues>();
    if (!eventIds.length) {
      return result;
    }
    const links = await this.find({
      params: {
        filters: {
          and: [
            { column: "variant", method: "eq", value: "cart-proposal" },
            {
              column: "crmModuleTaskStageId",
              method: "inArray",
              value: eventIds,
            },
          ],
        },
      },
    });
    const proposals = await this.proposalSelections(
      links.map(({ executionId }) => executionId),
    );
    const selections = new Map(
      proposals.map(({ executionId, result }) => [
        executionId,
        result?.cartSelection,
      ]),
    );
    for (const { crmModuleTaskStageId, executionId } of links) {
      const selection = customerWorkCartSelectionSchema.safeParse(
        selections.get(executionId),
      );
      if (selection.success) {
        result.set(crmModuleTaskStageId, {
          detail: {
            cartSelection: { proposalId: executionId, ...selection.data },
          },
        });
      }
    }
    return result;
  }

  link(input: {
    executionId: string;
    crmModuleTaskStageId: string;
    crmModuleTaskStageEventId?: string;
    originStage?: boolean;
    appliedRevision?: number;
  }) {
    return this.repository.withExecutionLock(input.executionId, async () => {
      const { executionId, crmModuleTaskStageId, crmModuleTaskStageEventId } =
        input;
      const isOrigin = input.originStage || Boolean(crmModuleTaskStageEventId);
      if (isOrigin && input.appliedRevision !== undefined) {
        throw new Error(
          "Validation error. Only a destination stage can record the applied revision",
        );
      }
      const links = await this.find({
        params: {
          filters: {
            and: [
              { column: "executionId", method: "eq", value: executionId },
              {
                column: "variant",
                method: "inArray",
                value: ["stage", "origin-stage", "event"],
              },
            ],
          },
        },
      });
      const stage = links.find(
        (row) =>
          row.variant === (isOrigin ? "origin-stage" : "stage") &&
          row.crmModuleTaskStageId === crmModuleTaskStageId,
      );
      if (!isOrigin && stage) {
        if (
          input.appliedRevision !== undefined &&
          stage.appliedRevision !== input.appliedRevision
        ) {
          throw new Error(
            "Conflict error. The execution was applied at another stage revision",
          );
        }
        return stage;
      }
      const origin = links.find((row) => row.variant === "origin-stage");
      const event = links.find((row) => row.variant === "event");
      if (isOrigin) {
        if (
          (origin && origin.crmModuleTaskStageId !== crmModuleTaskStageId) ||
          (event && event.crmModuleTaskStageId !== crmModuleTaskStageEventId)
        ) {
          throw new Error(
            "Conflict error. The execution already has an originating task stage",
          );
        }
        if (origin && (!crmModuleTaskStageEventId || event)) return origin;
      }
      await this.validateTaskStage(
        crmModuleTaskStageId,
        crmModuleTaskStageEventId,
        input.appliedRevision,
      );
      if (crmModuleTaskStageEventId && !event) {
        await this.create({
          data: {
            executionId,
            crmModuleTaskStageId: crmModuleTaskStageEventId,
            variant: "event",
          },
        });
      }
      if (origin && isOrigin) return origin;
      return this.create({
        data: {
          executionId,
          crmModuleTaskStageId,
          variant: isOrigin ? "origin-stage" : "stage",
          appliedRevision: input.appliedRevision,
        },
      });
    });
  }
}
