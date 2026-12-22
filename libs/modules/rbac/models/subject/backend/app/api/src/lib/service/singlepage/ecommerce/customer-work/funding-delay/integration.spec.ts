/**
 * BDD Suite: work paused until the store replenishes its account
 * Given an unanswered message and an active employee reply
 * When a funding delay is reported twice and the store replenishes its balance
 * Then the customer sees one message and the saved action resumes with a new start time.
 */
import { randomUUID } from "node:crypto";
import type { ITaskHistoryEvent as CrmTaskEvent } from "@sps/ecommerce/relations/orders-to-crm-module-tasks-to-stages/sdk/model/src/lib/workflow";
import {
  AI_EXECUTION_ACTION_VARIANT,
  AI_EXECUTION_ACTION_VERSION,
  parseAiExecutionActionPayload,
} from "@sps/rbac/models/subject/sdk/model/src/lib/ai-execution-action";
import { Service } from "../index";
import { criteria } from "../utils";
import {
  createAppAssembly,
  withConsistencyDatabase,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { configureSubjectRecordAccess } from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import { KV_PROVIDER } from "@sps/shared-utils";
import { Provider as KvProvider } from "@sps/providers-kv";

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
});

it.each(["fixed", "metered"])(
  "shows one notice and resumes the same reply for a %s order",
  async (paymentMode) => {
    const subject = configureSubjectRecordAccess(createAppAssembly());
    const { social } = subject.modules;
    const rollback = new Error("Discard funding delay");
    try {
      await getDrizzle({}).transaction((tx) =>
        withConsistencyDatabase(tx, async () => {
          const chat = await social.chat.create({
            data: { variant: "customer-work" },
          });
          const thread = await social.thread.create({ data: {} });
          await social.chatsToThreads.create({
            data: { chatId: chat.id, threadId: thread.id },
          });
          const scope = {
            storeId: randomUUID(),
            taskId: randomUUID(),
            eventId: randomUUID(),
            assignmentRevision: 3,
            assigneeId: randomUUID(),
          };
          const task = {
            ...scope,
            id: scope.taskId,
            customerId: randomUUID(),
            orderId: randomUUID(),
            stageId: "file",
            assigneeKind: "ai",
            status: "active",
          };
          const initialStartedAt = "2024-01-01T00:00:00.000Z";
          const action = await social.action.create({
            data: {
              variant: AI_EXECUTION_ACTION_VARIANT,
              payload: {
                version: AI_EXECUTION_ACTION_VERSION,
                runId: "reply:" + scope.eventId,
                phase: "reply_generation",
                status: "running",
                replySocialProfileId: scope.assigneeId,
                startedAt: initialStartedAt,
                steps: [],
              },
            },
          });
          const event = {
            id: scope.eventId,
            kind: "customer-message",
            pending: true,
            taskId: task.id,
            assignmentRevision: scope.assignmentRevision,
            detail: { replyActionId: action.id },
          };
          const service = new Service({
            module: subject.module,
            modules: {
              social,
              crm: {
                task: {
                  withTask: async (
                    _input: unknown,
                    run: (task: unknown) => Promise<unknown>,
                  ) => run(task),
                  getFunnel: async () => ({
                    definition: {
                      stages: [
                        {
                          id: "file",
                          name: "Подготовка результата",
                          actions: [],
                        },
                      ],
                    },
                  }),
                },
                tasksToStages: { findByIdEvent: async () => event },
              },
              ecommerce: {
                order: {
                  work: {
                    findByOrder: async () => ({
                      taskId: task.id,
                      storeId: task.storeId,
                      kind: "individual-service",
                      paymentMode,
                    }),
                  },
                },
              },
            },
          } as never);
          jest
            .spyOn(service, "workspaceChannel")
            .mockResolvedValue({
              chatId: chat.id,
              threadId: thread.id,
            } as never);
          const readAction = async () =>
            parseAiExecutionActionPayload(
              (await social.action.findById({ id: action.id }))!,
            );
          for (let attempt = 0; attempt < 2; attempt++) {
            await expect(service.notifyStoreFundingDelay(scope)).resolves.toBe(
              true,
            );
            await expect(readAction()).resolves.toMatchObject({
              status: "awaiting-funds",
              startedAt: initialStartedAt,
            });
          }
          const messages = await social.threadsToMessages.find(
            criteria({ threadId: thread.id }),
          );
          expect(messages).toHaveLength(1);
          const notice = await social.message.findById({
            id: messages[0].messageId,
          });
          expect(notice?.description).toContain(
            "магазину нужно пополнить свой счёт в USD",
          );
          await service.resumeReplyAfterFunding(event as CrmTaskEvent);
          const resumed = await readAction();
          expect(resumed).toMatchObject({
            status: "running",
            runId: "reply:" + scope.eventId,
          });
          expect(Date.parse(resumed!.startedAt)).toBeGreaterThan(
            Date.parse(initialStartedAt),
          );
          await expect(
            social.threadsToMessages.find(criteria({ threadId: thread.id })),
          ).resolves.toEqual(messages);
          throw rollback;
        }),
      );
    } catch (error) {
      if (error !== rollback) throw error;
    }
  },
);
