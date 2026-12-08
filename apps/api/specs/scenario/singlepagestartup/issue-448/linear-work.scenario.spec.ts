import { randomUUID } from "node:crypto";
import Decimal from "decimal.js";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import {
  createAppAssembly,
  withConsistencyDatabase,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { Table as Task } from "@sps/crm/models/task/backend/repository/database";
import { Provider as KvProvider } from "@sps/providers-kv";
import { createService } from "@sps/rbac/models/execution/backend/app/api/src/lib/bootstrap";
import { Handler as MessageHandler } from "@sps/rbac/models/subject/backend/app/api/src/lib/controller/singlepage/social-module/profile/find-by-id/chat/find-by-id/message/create";
import { KV_PROVIDER } from "@sps/shared-utils";
import { workAccounts } from "../../test-utils/work-accounts";

const rollback = new Error("Rollback linear work fixture");
const nextStageInstruction =
  "Start the outline with three business objectives.";
const outlineOutput =
  "The objectives are access, retention, and reliable fulfilment.";
const outlineEvidence = "The outline states three concrete objectives.";
const reviewInstruction = "Check that the outline covers the agreed scope.";
const reviewOutput = "The outline covers the agreed scope.";
const questions = {
  clarify: "Which materials are needed for the brief?",
  confirm: "I confirm the scope: one written business brief.",
  refuse: "I want to cancel the entire task and stop work.",
};

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) {
    kv.client.disconnect();
  }
});

it("processes a linear order discussion, including advancement, refusal and silence", async () => {
  const previousKey = process.env.OPEN_AI_API_KEY;
  process.env.OPEN_AI_API_KEY = "offline-linear-work";
  let checkConcurrentAck: (() => Promise<void>) | undefined;
  const provider = jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (url, options) => {
      expect(String(url)).toBe("https://api.openai.com/v1/chat/completions");
      const request = JSON.parse(String(options?.body));
      const context = JSON.stringify(request.messages);
      const decision = context.includes(
        "Decide whether the current CRM stage condition",
      );
      let output: string;
      if (decision) {
        output = JSON.stringify(
          context.includes(questions.refuse)
            ? { refusal: questions.refuse }
            : {
                complete: context.includes(outlineEvidence)
                  ? context.includes(outlineOutput)
                  : context.includes(questions.confirm),
              },
        );
      } else if (context.includes(reviewInstruction)) {
        expect(request.messages).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              role: "user",
              content: questions.confirm,
            }),
            expect.objectContaining({
              role: "assistant",
              content: `Previous stage result:\n${outlineOutput}`,
            }),
          ]),
        );
        output = reviewOutput;
      } else if (context.includes(nextStageInstruction)) {
        await checkConcurrentAck?.();
        output = outlineOutput;
      } else if (context.includes(questions.clarify)) {
        output = "Please send the business description and current offer.";
      } else {
        output = "We can agree on the scope of the written business brief.";
      }
      return Response.json({
        id: randomUUID(),
        choices: [{ message: { content: output } }],
        usage: { prompt_tokens: 100, completion_tokens: 25 },
      });
    });
  try {
    await getDrizzle({})
      .transaction((tx) =>
        withConsistencyDatabase(tx, async () => {
          const worker = createService(createAppAssembly());
          const { crm, billing, ecommerce, rbac, social } = worker.modules;
          const subject = rbac.subject;
          const owner = await subject.create({ data: {} });
          const store = await ecommerce.store.create({ data: {} });
          await rbac.subjectsToEcommerceModuleStores.create({
            data: {
              subjectId: owner.id,
              ecommerceModuleStoreId: store.id,
              variant: "owner",
            },
          });
          const { usd, storeWallet, open } = await workAccounts(
            subject,
            store.id,
            owner.id,
          );
          await billing.walletsToCurrencies.applyDelta(
            storeWallet,
            usd.id,
            "10",
          );
          const createEmployee = async (name: string) => {
            const result = await subject.crmWorkspace.execute(owner.id, {
              kind: "create-employee",
              employee: { storeId: store.id, name, operationKey: randomUUID() },
            });
            if (result.kind !== "create-employee")
              throw new Error("Expected a store employee");
            await open(result.data.id);
            return result.data.id;
          };
          const intakeEmployee = await createEmployee("Brief intake");
          const workEmployee = await createEmployee("Brief specialist");
          const reviewEmployee = await createEmployee("Brief reviewer");
          const { product, offer } = await subject.ecommerceCatalog.createOffer(
            {
              subjectId: owner.id,
              data: {
                storeId: store.id,
                product: {
                  title: { en: "Written business brief" },
                  kind: "service",
                  formula: "unit_price * quantity",
                },
                settings: {
                  standalone: true,
                  requiresResultAcceptance: true,
                  workPaymentMode: "fixed-result",
                },
                prices: [{ currencyId: usd.id, amount: "3" }],
              },
            },
          );
          await crm.funnel.save({
            storeId: store.id,
            name: "Written business brief",
            kind: "individual-service",
            bindings: { offerIds: [offer.id] },
            definition: {
              progression: "linear",
              initialStageId: "scope",
              stages: [
                {
                  id: "scope",
                  name: "Confirm scope",
                  defaultAssigneeSubjectId: intakeEmployee,
                  instruction:
                    "Agree on the scope of the written business brief.",
                  evidenceInstruction:
                    "The customer explicitly confirms the scope.",
                  waiting: {
                    expectedEvent: "message",
                    deadlineSeconds: 120,
                    reminderSeconds: [60],
                  },
                  actions: [],
                },
                {
                  id: "outline",
                  name: "Outline",
                  defaultAssigneeSubjectId: workEmployee,
                  instruction: nextStageInstruction,
                  evidenceInstruction: outlineEvidence,
                  actions: [],
                },
                {
                  id: "review",
                  name: "Review",
                  defaultAssigneeSubjectId: reviewEmployee,
                  instruction: reviewInstruction,
                  actions: [],
                },
              ],
            },
          });
          const route = new Hono();
          route.post(
            "/subjects/:id/profiles/:socialModuleProfileId/chats/:socialModuleChatId/threads/:socialModuleThreadId/messages",
            (context, next) =>
              new MessageHandler(subject).execute(context, next),
          );
          const openDiscussion = async () => {
            const buyer = await subject.create({ data: {} });
            const view = await subject.customerWork.execute(buyer.id, {
              operation: "add",
              storeId: store.id,
              productId: product.id,
              offerId: offer.id,
              operationKey: randomUUID(),
              selection: { billingModuleCurrencyId: usd.id },
            });
            const [profile] = await rbac.subjectsToSocialModuleProfiles.find({
              params: {
                filters: {
                  and: [
                    { column: "subjectId", method: "eq", value: buyer.id },
                    { column: "variant", method: "eq", value: "default" },
                  ],
                },
              },
            });
            const post = async (
              description: string,
              sourceSystemId = randomUUID(),
            ) => {
              const body = new FormData();
              body.set("data", JSON.stringify({ description, sourceSystemId }));
              const response = await route.request(
                `/subjects/${buyer.id}/profiles/${profile.socialModuleProfileId}/chats/${view.chatId}/threads/${view.threadId}/messages`,
                { method: "POST", body },
              );
              if (!response.ok) throw new Error(await response.text());
              const payload: { data: { id: string } } = await response.json();
              return payload.data.id;
            };
            const scope = { storeId: store.id, taskId: view.taskId };
            const pending = async (messageId: string) => {
              const request = await subject.customerWork.pendingForMessage({
                threadId: view.threadId,
                messageId,
              });
              if (!request)
                throw new Error("The customer message has no queued work");
              return request;
            };
            const nextEntry = async () => {
              const [request] = await subject.customerWork.listPendingWork({
                taskId: scope.taskId,
              });
              if (!request) {
                const task = await crm.task.get(scope);
                throw new Error(
                  `No queued entry for ${task.stageId} (${task.status}, assigned: ${task.assigneeKind})`,
                );
              }
              expect(
                await crm.tasksToStages.findById({ id: request.eventId }),
              ).toMatchObject({ kind: "stage-entry" });
              return request;
            };
            return { buyer, scope, post, pending, nextEntry };
          };
          const links = (executionId: string) =>
            worker.messageLinks.find({
              params: {
                filters: {
                  and: [
                    { column: "executionId", method: "eq", value: executionId },
                  ],
                },
              },
            });
          const verifyOutput = async (
            executionId: string,
            description: string,
          ) => {
            const output = (await links(executionId)).find(
              ({ variant }) => variant === "output",
            );
            expect(output).toBeDefined();
            expect(
              await social.message.findById({
                id: output!.socialModuleMessageId,
              }),
            ).toMatchObject({ description });
            return output!.socialModuleMessageId;
          };
          const discussion = await openDiscussion();
          const greeting = await worker.dispatch(await discussion.nextEntry());
          expect(greeting.state).toBe("delivered");
          await verifyOutput(
            greeting.id,
            "We can agree on the scope of the written business brief.",
          );

          const key = randomUUID();
          const messageId = await discussion.post(questions.clarify, key);
          await expect(discussion.post(questions.clarify, key)).resolves.toBe(
            messageId,
          );
          const request = await discussion.pending(messageId);
          const storeBefore = await billing.walletsToCurrencies.total(
            storeWallet,
            usd.id,
          );
          const reply = await worker.dispatch(request);
          expect(reply.state).toBe("delivered");
          const firstResults = (
            await worker.findForTask(discussion.scope)
          ).filter(({ eventId }) => eventId === request.eventId);
          expect(firstResults).toHaveLength(2);
          const check = firstResults.find(
            ({ stepKey }) => stepKey === "stage-check",
          );
          expect(check).toMatchObject({
            state: "delivered",
            stageId: "scope",
            executorId: intakeEmployee,
            requesterId: discussion.buyer.id,
            result: { text: '{"complete":false}' },
          });
          for (const execution of firstResults) {
            expect(await links(execution.id)).toContainEqual(
              expect.objectContaining({
                variant: "input",
                socialModuleMessageId: messageId,
              }),
            );
            expect(
              (await worker.transactionIds(execution.id)).get("reservation"),
            ).toBeTruthy();
          }
          await verifyOutput(
            reply.id,
            "Please send the business description and current offer.",
          );
          expect(await crm.task.get(discussion.scope)).toMatchObject({
            stageId: "scope",
            assigneeId: intakeEmployee,
          });
          const storeAfter = await billing.walletsToCurrencies.total(
            storeWallet,
            usd.id,
          );
          expect(new Decimal(storeAfter).lt(storeBefore)).toBe(true);
          const calls = provider.mock.calls.length;
          await expect(worker.dispatch(request)).resolves.toEqual(reply);
          expect(provider).toHaveBeenCalledTimes(calls);
          expect(
            await billing.walletsToCurrencies.total(storeWallet, usd.id),
          ).toBe(storeAfter);

          const confirmation = await discussion.post(questions.confirm);
          const confirmationRequest = await discussion.pending(confirmation);
          const acknowledgeOldAssignment = jest.fn(async () => {
            const continuation =
              await subject.customerWork.stageEntryContinuation(
                confirmationRequest.eventId,
              );
            expect(continuation).toMatchObject({ assigneeId: workEmployee });
            await expect(
              subject.customerWork.ack({
                eventId: confirmationRequest.eventId,
                stale: true,
              }),
            ).resolves.toBe(false);
            expect(
              await crm.tasksToStages.findById({
                id: confirmationRequest.eventId,
              }),
            ).toMatchObject({ pending: true });
          });
          checkConcurrentAck = acknowledgeOldAssignment;
          const entered = await worker.dispatch(confirmationRequest);
          checkConcurrentAck = undefined;
          expect(acknowledgeOldAssignment).toHaveBeenCalledTimes(1);
          const executions = await worker.findForTask(discussion.scope);
          const advanced = executions.find(
            ({ eventId, stepKey }) =>
              eventId === confirmationRequest.eventId &&
              stepKey === "stage-check",
          );
          expect(advanced).toMatchObject({
            stageId: "scope",
            stepKey: "stage-check",
            result: { text: '{"complete":true}' },
          });
          expect(await crm.task.get(discussion.scope)).toMatchObject({
            stageId: "review",
            assigneeId: reviewEmployee,
          });
          expect(
            await crm.tasksToStages.stageStates(discussion.scope.taskId),
          ).toEqual({
            scope: "completed",
            outline: "completed",
            review: "current",
          });
          expect(await worker.findExecution(entered.id)).toMatchObject({
            stageId: "review",
            executorId: reviewEmployee,
            requesterId: discussion.buyer.id,
          });
          expect(await links(entered.id)).toContainEqual(
            expect.objectContaining({
              variant: "input",
              socialModuleMessageId: confirmation,
            }),
          );
          const outlined = executions.find(
            ({ stepKey, stageId }) =>
              stageId === "outline" && stepKey.endsWith(":reply"),
          );
          expect(outlined).toMatchObject({
            executorId: workEmployee,
            requesterId: discussion.buyer.id,
          });
          const outline = await crm.tasksToStages.stateForTask(
            discussion.scope.taskId,
            "outline",
          );
          expect(
            await worker.stageLinks.find({
              params: {
                filters: {
                  and: [
                    {
                      column: "executionId",
                      method: "eq",
                      value: advanced!.id,
                    },
                  ],
                },
              },
            }),
          ).toContainEqual(
            expect.objectContaining({
              variant: "stage",
              crmModuleTaskStageId: outline?.id,
              appliedRevision: outlined?.stageEntry?.stageRevision,
            }),
          );
          const outlineMessageId = await verifyOutput(
            outlined!.id,
            outlineOutput,
          );
          const reviewedOutline = executions.find(
            ({ stepKey, stageId }) =>
              stageId === "outline" && stepKey.endsWith(":stage-check"),
          );
          expect(reviewedOutline).toMatchObject({
            result: { text: '{"complete":true}' },
          });
          expect(await links(reviewedOutline!.id)).toContainEqual(
            expect.objectContaining({
              variant: "input",
              socialModuleMessageId: outlineMessageId,
            }),
          );
          await verifyOutput(entered.id, reviewOutput);
          const balanceAfterAdvance = await billing.walletsToCurrencies.total(
            storeWallet,
            usd.id,
          );
          const callsAfterAdvance = provider.mock.calls.length;
          await expect(worker.dispatch(confirmationRequest)).resolves.toEqual(
            entered,
          );
          expect(provider).toHaveBeenCalledTimes(callsAfterAdvance);
          expect(
            await billing.walletsToCurrencies.total(storeWallet, usd.id),
          ).toBe(balanceAfterAdvance);

          const declining = await openDiscussion();
          await worker.dispatch(await declining.nextEntry());
          const refusalMessage = await declining.post(questions.refuse);
          const refused = await worker.dispatch(
            await declining.pending(refusalMessage),
          );
          expect(await worker.findExecution(refused.id)).toMatchObject({
            stepKey: "stage-check",
            result: { text: JSON.stringify({ refusal: questions.refuse }) },
          });
          expect(await crm.task.get(declining.scope)).toMatchObject({
            stageId: "scope",
            status: "closed",
            outcome: "closed-without-result",
          });
          expect(
            await crm.tasksToStages.stageStates(declining.scope.taskId),
          ).toEqual({ scope: "closed", outline: "pending", review: "pending" });

          const silence = await openDiscussion();
          const expireAt = new Date(Date.now() - 1000);
          await tx
            .update(Task)
            .set({ nextActionAt: expireAt })
            .where(eq(Task.id, silence.scope.taskId));
          const waiting = await crm.task.get(silence.scope);
          expect(waiting.timer?.kind).toBe("reminder");
          const reminder = await crm.task.applyTimer({
            ...silence.scope,
            timerKey: waiting.timer!.key,
          });
          expect(reminder).toMatchObject({
            applied: true,
            event: { kind: "reminder-due" },
            task: { status: "waiting" },
          });
          const reminderInput = {
            ...silence.scope,
            eventId: reminder.event!.id,
          };
          const reminderMessage =
            await subject.customerWork.deliverReminder(reminderInput);
          expect(reminderMessage).toBeDefined();
          await expect(
            subject.customerWork.deliverReminder(reminderInput),
          ).resolves.toEqual(reminderMessage);
          await tx
            .update(Task)
            .set({ nextActionAt: expireAt, deadlineAt: expireAt })
            .where(eq(Task.id, silence.scope.taskId));
          const due = await crm.task.get(silence.scope);
          const expiry = { ...silence.scope, timerKey: due.timer!.key };
          await expect(crm.task.applyTimer(expiry)).resolves.toMatchObject({
            applied: true,
            event: null,
            task: { status: "closed", outcome: "closed-without-result" },
          });
          await expect(crm.task.applyTimer(expiry)).resolves.toMatchObject({
            applied: false,
          });
          expect(
            await crm.tasksToStages.stageStates(silence.scope.taskId),
          ).toEqual({ scope: "closed", outline: "pending", review: "pending" });
          throw rollback;
        }),
      )
      .catch((error: unknown) => {
        if (error !== rollback) throw error;
      });
  } finally {
    provider.mockRestore();
    if (previousKey === undefined) delete process.env.OPEN_AI_API_KEY;
    else process.env.OPEN_AI_API_KEY = previousKey;
  }
});
