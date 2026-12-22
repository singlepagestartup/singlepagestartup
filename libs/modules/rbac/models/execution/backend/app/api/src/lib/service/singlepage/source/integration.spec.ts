import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { KV_PROVIDER } from "@sps/shared-utils";
import { Provider as KvProvider } from "@sps/providers-kv";
import {
  createAppAssembly,
  withConsistencyDatabase,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { Table as Message } from "@sps/social/models/message/backend/repository/database";
import { Table as Subject } from "@sps/rbac/models/subject/backend/repository/database";
import { Table as Task } from "@sps/crm/models/task/backend/repository/database";
import { Table as Stage } from "@sps/crm/models/stage/backend/repository/database";
import { Table as TaskStage } from "@sps/crm/relations/tasks-to-stages/backend/repository/database";
import { Table as Execution } from "@sps/rbac/models/execution/backend/repository/database";
import { createService } from "../../../bootstrap";

it("recovers a message decision from its original Social input independently of system executions on that message", async () => {
  const service = createService(createAppAssembly());
  const db = getDrizzle({});
  const undo = new Error("Rollback execution source fixture");
  const source = randomUUID();
  try {
    await expect(
      db.transaction((tx) =>
        withConsistencyDatabase(tx, async () => {
          const [original, output] = await tx
            .insert(Message)
            .values([{ id: source }, { id: randomUUID() }])
            .returning();
          const [buyer, agent] = await tx
            .insert(Subject)
            .values([{ slug: randomUUID() }, { slug: randomUUID() }])
            .returning();
          const [stage] = await tx
            .insert(Stage)
            .values({
              key: randomUUID(),
              name: "Review",
              configuration: { instruction: "Review", actions: [] },
            })
            .returning();
          const [task] = await tx
            .insert(Task)
            .values({
              stageId: stage.key,
              status: "active",
              openingKey: randomUUID(),
              openingDigest: randomUUID(),
            })
            .returning();
          const state = {
            taskId: task.id,
            stageId: stage.id,
            status: "active" as const,
            revision: 1,
            assignmentRevision: 1,
            operationKey: randomUUID(),
            operationDigest: randomUUID(),
            detail: {},
          };
          const [current, event] = await tx
            .insert(TaskStage)
            .values([
              { ...state, kind: "stage-state", variant: "current" },
              {
                ...state,
                kind: "customer-work-resumed",
                variant: "history",
                pending: true,
                operationKey: randomUUID(),
              },
            ])
            .returning();
          const base = {
            assignmentRevision: 1,
            publicationId: randomUUID(),
            currencyId: randomUUID(),
            provider: "openai" as const,
            externalAccount: "test",
            model: "test",
            maximum: "0",
            state: "delivered" as const,
            terms: {
              maxInputTokens: 1,
              maxOutputTokens: 1,
              inputUsdPerMillion: "0",
              outputUsdPerMillion: "0",
              workMultiplier: "1",
              version: "1",
            },
          };
          const [check, system] = await tx
            .insert(Execution)
            .values([
              {
                ...base,
                capability: "decision",
                stepKey: "stage-entry:1:stage-check",
              },
              { ...base, capability: "text", stepKey: "reply" },
            ])
            .returning();
          await service.stageLinks.link({
            executionId: check.id,
            crmModuleTaskStageId: current.id,
            originStage: true,
          });
          await service.stageLinks.link({
            executionId: check.id,
            crmModuleTaskStageId: current.id,
            appliedRevision: current.revision,
          });
          await service.stageLinks.link({
            executionId: system.id,
            crmModuleTaskStageId: current.id,
            crmModuleTaskStageEventId: event.id,
          });
          await service.messageLinks.link({
            executionId: check.id,
            socialModuleMessageId: output.id,
            variant: "input",
          });
          await service.messageLinks.link({
            executionId: check.id,
            socialModuleMessageId: original.id,
            variant: "origin-input",
          });
          await service.messageLinks.link({
            executionId: system.id,
            socialModuleMessageId: original.id,
            variant: "input",
          });
          await service.messageLinks.link({
            executionId: system.id,
            socialModuleMessageId: output.id,
            variant: "output",
          });
          const participants = service.modules.rbac.subject.workParticipants;
          await participants.create({
            data: {
              executionId: check.id,
              subjectId: buyer.id,
              variant: "requester",
              origin: true,
            },
          });
          await participants.create({
            data: {
              executionId: check.id,
              subjectId: agent.id,
              variant: "executor",
              origin: true,
            },
          });
          expect(
            await service.messageLinks.repository.forSource(source),
          ).toEqual([{ executionId: check.id }]);
          expect(
            await service.messageLinks.repository.forSource(output.id),
          ).toEqual([]);
          expect(
            await service.messageLinks.repository.hasPublishedOutput(source),
          ).toBe(false);
          expect(
            await service.messageLinks.repository.hasPublishedOutput(event.id),
          ).toBe(true);
          expect(
            await service.messageLinks.repository.hasPublishedOutput(
              event.id,
              task.id,
            ),
          ).toBe(true);
          expect(
            await service.messageLinks.repository.hasPublishedOutput(
              event.id,
              randomUUID(),
            ),
          ).toBe(false);
          const accepted = {
            eventKind: "customer-message" as const,
            eventId: source,
            messageId: source,
            taskId: task.id,
            stageStateId: current.id,
            stageRevision: current.revision,
            customerId: buyer.id,
            assigneeId: agent.id,
            assignmentRevision: 1,
            publicationId: base.publicationId,
          };
          expect(
            await service.stageLinks.repository.acceptedWork(accepted),
          ).toBe(true);
          expect(
            await service.stageLinks.repository.acceptedWork({
              ...accepted,
              assigneeId: buyer.id,
            }),
          ).toBe(false);
          expect(
            await service.stageLinks.pendingStageEntries({
              eventId: source,
              limit: 1,
            }),
          ).toMatchObject([
            {
              eventId: source,
              decisionExecutionId: check.id,
              stageStateId: current.id,
              assigneeId: agent.id,
              assignmentRevision: 1,
            },
          ]);
          expect(
            await service.stageLinks.repository.hasTerminalMessageWork(source),
          ).toBe(false);
          await tx
            .update(Execution)
            .set({ stepKey: "reply" })
            .where(eq(Execution.id, check.id));
          expect(
            await service.stageLinks.repository.hasTerminalMessageWork(source),
          ).toBe(true);
          expect(
            await service.repository.hasUnfinishedOrReplyExecution(
              source,
              source,
            ),
          ).toBe(true);
          expect(
            await tx
              .select({ id: TaskStage.id })
              .from(TaskStage)
              .where(eq(TaskStage.id, source)),
          ).toEqual([]);
          throw undo;
        }),
      ),
    ).rejects.toBe(undo);
    expect(
      await db
        .select({ id: Message.id })
        .from(Message)
        .where(eq(Message.id, source)),
    ).toEqual([]);
  } finally {
    await getPostgresClient().end();
    resetPostgresClient();
    const kv = new KvProvider({ type: KV_PROVIDER }).client;
    if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
  }
}, 30000);
