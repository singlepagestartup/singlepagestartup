import { connectAgentProvider } from "../../../test-utils/agent-provider";
import { workAccounts } from "../../../test-utils/work-accounts";
import { randomUUID } from "node:crypto";
import { loadScenarioEnv } from "../../issue-154/test-utils/env";

import { withConsistencyDatabase } from "@sps/shared-backend-api";
import { createScenarioAssembly } from "../../../test-utils/assembly";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { createService } from "@sps/rbac/models/execution/backend/app/api/src/lib/bootstrap";
import { WorkLedger } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/startup/billing/work-ledger";
import { ProviderConnections } from "@sps/rbac/models/execution/backend/app/api/src/lib/service/startup/provider-connections";
import { Provider as KvProvider } from "@sps/providers-kv";
import { KV_PROVIDER, OPEN_AI_STAGE_DECISION_MODEL } from "@sps/shared-utils";

const rollback = new Error("Remove nested-work scenario fixtures");
loadScenarioEnv();
const secret = "customer-qa-fixture-key";

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) {
    kv.client.disconnect();
  }
});

it("runs separate private steps through the employee Identity and publishes one final reply", async () => {
  await getDrizzle({})
    .transaction(async (tx) => {
      await withConsistencyDatabase(tx, async () => {
        const worker = createService(createScenarioAssembly());
        const { crm, rbac, ecommerce, billing, social, knowledge } =
          worker.modules;
        const subject = rbac.subject;
        const [owner, customer] = [
          await subject.create({ data: {} }),
          await subject.create({ data: {} }),
        ];
        const store = await ecommerce.store.create({ data: {} });
        await rbac.subjectsToEcommerceModuleStores.create({
          data: {
            subjectId: owner.id,
            ecommerceModuleStoreId: store.id,
            variant: "owner",
          },
        });
        const created =
          await subject.ecommerceModuleStoreFindByIdEmployeeCreate.execute(
            owner.id,
            {
              storeId: store.id,
              name: "Phone support",
              operationKey: randomUUID(),
            },
          );
        if (created.kind !== "create-employee") {
          throw new Error("Expected a store employee");
        }
        const assigneeId = created.data.id;
        await connectAgentProvider(
          subject,
          owner.id,
          store.id,
          assigneeId,
          secret,
        );
        const assignedRole =
          "Use the support handbook. ".repeat(180) +
          "Assigned role final sentence.";
        await social.profile.update({
          id: created.data.profileId,
          data: { description: { en: assignedRole } },
        });
        const product = await ecommerce.product.create({
          data: { adminTitle: "Fixture phone" },
        });
        const offer = await ecommerce.storesToProducts.create({
          data: {
            storeId: store.id,
            productId: product.id,
            sku: randomUUID(),
          },
        });
        const {
          usd: currency,
          storeWallet,
          open,
        } = await workAccounts(subject, store.id, owner.id);
        await open(assigneeId);
        await billing.walletsToCurrencies.applyDelta(
          storeWallet,
          currency.id,
          "10",
        );
        const ownerWalletId =
          await subject.module.subjectsToBillingModuleWallets.ensureDefaultWallet(
            owner.id,
          );
        await billing.wallet.updateCurrencyPolicy(ownerWalletId, "single", [
          currency.id,
        ]);
        await billing.walletsToCurrencies.applyDelta(
          ownerWalletId,
          currency.id,
          "10",
        );
        const draft = await ecommerce.storesToCrmModuleFunnels.save({
          storeId: store.id,
          name: "Classify and answer",
          kind: "consultation",
          definition: {
            initialStageId: "reply",
            stages: [
              {
                id: "reply",
                name: "Reply",
                defaultAssigneeSubjectId: assigneeId,
                instruction: "Discuss the requested phone.",
                operations: ["request-routing"],
                actions: [],
              },
              { id: "review", name: "Review", actions: [] },
            ],
          },
        });
        const intake = await subject.customerWork.execute(customer.id, {
          operation: "ask",
          storeId: store.id,
          offerId: offer.id,
          productId: product.id,
          operationKey: randomUUID(),
        });
        const task = await crm.task.get({
          storeId: store.id,
          taskId: intake.taskId,
        });
        expect(task.assigneeId).toBe(assigneeId);
        const connections = new ProviderConnections(worker);
        const legacyReplyModel = "gpt-5.4-mini-2026-03-17";
        const [customerProfile] =
          await rbac.subjectsToSocialModuleProfiles.find({
            params: {
              filters: {
                and: [
                  { column: "subjectId", method: "eq", value: customer.id },
                  { column: "variant", method: "eq", value: "default" },
                ],
              },
            },
          });
        const completionUrl = "https://api.openai.com/v1/chat/completions";
        const decisionUrl = "https://api.openai.com/v1/decisions";
        const decisionResponse = (
          url: string,
          body: {
            model: string;
            questions: { name: string; choices: { value: string }[] }[];
          },
          name: string,
          choice: string,
          inputTokens: number,
        ) => {
          expect(url).toBe(decisionUrl);
          expect(body.model).toBe(OPEN_AI_STAGE_DECISION_MODEL);
          expect(body).not.toHaveProperty("reasoning");
          expect(body).not.toHaveProperty("reasoning_effort");
          expect(body.questions).toHaveLength(1);
          const [question] = body.questions;
          expect(question.name).toBe(name);
          const offered = question.choices.map(({ value }) => value);
          expect(offered).toContain(choice);
          return Response.json(
            {
              model: body.model,
              answers: [
                {
                  type: "choice",
                  name,
                  choice,
                  confidence: 1,
                  probabilities: offered.map((value) => ({
                    value,
                    probability: value === choice ? 1 : 0,
                  })),
                },
              ],
              usage: {
                input_tokens: inputTokens,
                input_tokens_details: {
                  cached_tokens: 0,
                  cache_write_tokens: 0,
                },
                output_tokens: 0,
              },
            },
            { headers: { "x-request-id": randomUUID() } },
          );
        };
        const external = jest
          .spyOn(globalThis, "fetch")
          .mockImplementation(async (url, options) => {
            expect(new Headers(options?.headers).get("Authorization")).toBe(
              `Bearer ${secret}`,
            );
            const content = String(options?.body);
            expect(content).not.toContain(secret);
            const executions = await worker.findForTask({ taskId: task.id });
            const step = executions.find(
              (entry) => entry.state === "dispatching",
            );
            expect(step).toBeDefined();
            const settings = await connections.list(owner.id, store.id);
            expect(
              settings.operations.some(
                (entry) =>
                  entry.operationKey === `work:${step?.id}` &&
                  entry.state === "held",
              ),
            ).toBe(true);
            const body = JSON.parse(content);
            if (String(url) === decisionUrl) {
              return decisionResponse(
                String(url),
                body,
                "route",
                "answer",
                1250,
              );
            }
            expect(String(url)).toBe(completionUrl);
            expect(body.messages).toContainEqual({
              role: "system",
              content: `Assigned employee role\n${assignedRole}`,
            });
            expect(body.model).toBe(legacyReplyModel);
            expect(body.reasoning_effort).toBe("high");
            return Response.json({
              id: "fixture-reply",
              choices: [
                { message: { content: "The phone has a 6-inch screen." } },
              ],
              usage: { prompt_tokens: 30, completion_tokens: 12 },
            });
          });
        try {
          const input = {
            customerId: customer.id,
            chatId: intake.chatId,
            threadId: intake.threadId,
            profileId: customerProfile.socialModuleProfileId,
            text: "What size is this phone?",
            sourceSystemId: randomUUID(),
            hasAttachments: false,
          };
          await expect(
            subject.customerWork.messageFromThread({
              ...input,
              metadata: {
                provider: { modelId: legacyReplyModel, reasoning: "max" },
              },
            }),
          ).rejects.toThrow("reasoning effort is unavailable for this model");
          await expect(
            subject.customerWork.messageFromThread({
              ...input,
              metadata: {
                provider: { modelId: "gpt-6.2-astra", reasoning: "low" },
              },
            }),
          ).rejects.toThrow("reasoning effort is unavailable for this model");
          const metadata = {
            provider: { modelId: legacyReplyModel, reasoning: "high" },
          };
          const saved = await subject.customerWork.messageFromThread({
            ...input,
            metadata,
          });
          expect(saved?.metadata).toMatchObject(metadata);
          if (!saved) {
            throw new Error("Fixture message is not recorded");
          }
          await expect(
            subject.customerWork.messageFromThread({ ...input, metadata }),
          ).resolves.toMatchObject({ id: saved.id });
          await expect(
            subject.customerWork.messageFromThread({
              ...input,
              metadata: { provider: { modelId: legacyReplyModel } },
            }),
          ).rejects.toThrow("This request key belongs to another message");
          const message = await subject.customerWork.pendingForMessage({
            threadId: intake.threadId,
            messageId: saved.id,
          });
          if (!message) {
            throw new Error("Fixture message is not queued");
          }
          const providerRequests = () =>
            external.mock.calls.map(([url]) => String(url));
          const run = { ...message, capability: "text" as const };
          const settlementFailure = new Error(
            "Temporary failure before wallet posting",
          );
          const interrupted = jest
            .spyOn(WorkLedger.prototype, "settleByReservationId")
            .mockRejectedValueOnce(settlementFailure);
          try {
            await expect(worker.dispatch(run)).rejects.toBe(settlementFailure);
          } finally {
            interrupted.mockRestore();
          }
          const routingRequests = providerRequests();
          expect(routingRequests).toEqual([decisionUrl]);
          const [received] = await worker.findForTask({ taskId: task.id });
          expect(received).toMatchObject({
            state: "received",
            stepKey: "request-routing",
            executorId: assigneeId,
            providerMode: "identity",
            result: { usage: { basis: "rate-card", usd: "0.000125" } },
          });
          const reservationId = (await worker.transactionIds(received.id)).get(
            "reservation",
          );
          expect(reservationId).toBeDefined();
          await worker.reconcile(30, store.id);
          const recovered = await worker.transactionIds(received.id);
          expect(recovered.get("reservation")).toBe(reservationId);
          const transfers = (
            await connections.list(owner.id, store.id)
          ).operations.filter((entry) => entry.reservationId === reservationId);
          expect(transfers).toEqual([
            expect.objectContaining({
              id: recovered.get("payout"),
              senderId: null,
              senderWalletId: storeWallet,
              recipientId: assigneeId,
              amount: "0.000125000000",
            }),
          ]);
          await worker.reconcile(30, store.id);
          expect(await worker.transactionIds(received.id)).toEqual(recovered);
          expect(providerRequests()).toEqual(routingRequests);
          // The routing step has already settled when preparing the final reply fails.
          const createExecution = worker.create.bind(worker);
          const outage = jest
            .spyOn(worker, "create")
            .mockImplementation(async (props) => {
              if (props.data.stepKey === "reply") {
                throw new Error("Temporary failure preparing the reply");
              }
              return createExecution(props);
            });
          try {
            await expect(worker.dispatchAssignedMessage(run)).resolves.toEqual({
              id: saved.id,
              state: "queued",
            });
            expect(providerRequests()).toEqual(routingRequests);
            const pendingView = await subject.customerWork.view(customer.id, {
              storeId: store.id,
              taskId: task.id,
            });
            expect(
              pendingView.messages.filter((entry) => entry.kind === "operator"),
            ).toEqual([]);
            await expect(
              subject.customerWork.preparationFailures(saved.id),
            ).resolves.toBe(1);
            await expect(
              subject.customerWork.pendingForMessage({
                threadId: intake.threadId,
                messageId: saved.id,
              }),
            ).resolves.toMatchObject({
              eventId: saved.id,
              messageId: saved.id,
            });
          } finally {
            outage.mockRestore();
          }
          const result = await worker.dispatch(run);
          expect(result.state).toBe("delivered");
          const replyRequests = providerRequests();
          expect(replyRequests.slice(routingRequests.length)).toEqual([
            completionUrl,
          ]);
          await expect(
            createService(createScenarioAssembly()).dispatch(run),
          ).resolves.toEqual(result);
          expect(providerRequests()).toEqual(replyRequests);
          const [originStage, relatedStage] = await Promise.all([
            crm.tasksToStages.stateForTask(task.id, "reply"),
            crm.tasksToStages.stateForTask(task.id, "review"),
          ]);
          if (!originStage || !relatedStage) {
            throw new Error("Expected two stable stages on the task");
          }
          const relatedStageInput = {
            executionId: result.id,
            crmModuleTaskStageId: relatedStage.id,
          };
          const relatedLink = await worker.stageLinks.link(relatedStageInput);
          await expect(
            worker.stageLinks.link(relatedStageInput),
          ).resolves.toEqual(relatedLink);
          const executions = await worker.findForTask({ taskId: task.id });
          expect(executions.map(({ stepKey }) => stepKey).sort()).toEqual([
            "reply",
            "request-routing",
          ]);
          const stageLinks = await worker.stageLinks.find({
            params: {
              filters: {
                and: [
                  {
                    column: "executionId",
                    method: "inArray",
                    value: executions.map(({ id }) => id),
                  },
                ],
              },
            },
          });
          expect(
            stageLinks.filter(
              ({ crmModuleTaskStageId }) =>
                crmModuleTaskStageId === originStage.id,
            ),
          ).toHaveLength(2);
          expect(
            stageLinks
              .filter(({ executionId }) => executionId === result.id)
              .map(({ variant, crmModuleTaskStageId }) => [
                variant,
                crmModuleTaskStageId,
              ])
              .sort(),
          ).toEqual([
            ["origin-stage", originStage.id],
            ["stage", relatedStage.id],
          ]);
          const inputLinks = await worker.messageLinks.find({
            params: {
              filters: {
                and: [
                  {
                    column: "executionId",
                    method: "inArray",
                    value: executions.map(({ id }) => id),
                  },
                  { column: "variant", method: "eq", value: "input" },
                ],
              },
            },
          });
          expect(
            inputLinks
              .map(({ executionId, socialModuleMessageId }) => [
                executionId,
                socialModuleMessageId,
              ])
              .sort(),
          ).toEqual(executions.map(({ id }) => [id, saved.id]).sort());
          await subject.workParticipants.create({
            data: {
              executionId: result.id,
              variant: "executor",
              subjectId: owner.id,
            },
          });
          expect(await worker.findExecution(result.id)).toMatchObject({
            executorId: assigneeId,
            requesterId: customer.id,
            stageId: "reply",
            eventId: run.eventId,
          });
          const settings = await connections.list(owner.id, store.id);
          const journal = settings.operations.flatMap((entry) =>
            entry.providerWork ? [entry.providerWork] : [],
          );
          expect(journal.map(({ stepKey }) => stepKey).sort()).toEqual([
            "reply",
            "request-routing",
          ]);
          expect(
            journal.every(
              ({ basis, eventId }) =>
                basis === "rate-card" && eventId === message.eventId,
            ),
          ).toBe(true);
          expect(JSON.stringify(settings)).not.toContain(secret);
          const view = await subject.customerWork.view(customer.id, {
            storeId: store.id,
            taskId: task.id,
          });
          expect(
            view.messages
              .filter((entry) => entry.kind === "operator")
              .map((entry) => entry.body),
          ).toEqual(["The phone has a 6-inch screen."]);
          const source = await knowledge.source.upsertSourceBySlug(
            {
              slug: `fixture-index-${randomUUID()}`,
              title: "Phone specification",
              content:
                "The phone has a six-inch screen and a battery warranty.",
            },
            true,
          );
          if (!source) {
            throw new Error("Fixture source was not created");
          }
          await subject.module.subjectsToEcommerceModuleProducts.create({
            data: {
              subjectId: created.data.id,
              ecommerceModuleProductId: offer.productId,
              variant: "store-expert",
            },
          });
          await social.profilesToKnowledgeModuleSources.create({
            data: {
              profileId: created.data.profileId,
              knowledgeModuleSourceId: source.id,
            },
          });
          const indexDraft = await ecommerce.storesToCrmModuleFunnels.save({
            storeId: store.id,
            kind: "consultation",
            name: "Index phone",
            definition: {
              initialStageId: "index",
              maintenanceSourceId: source.id,
              stages: [
                { id: "index", name: "Index", instruction: "", actions: [] },
              ],
            },
          });
          const indexing = await crm.task.open({
            storeId: store.id,
            funnelId: indexDraft.id,
            offerId: offer.id,
            customerId: owner.id,
            actorId: owner.id,
            operationKey: randomUUID(),
          });
          const indexScope = { storeId: store.id, taskId: indexing.id };
          await crm.task.assign({
            ...indexScope,
            actorId: owner.id,
            assigneeKind: "ai",
            assigneeId,
            expectedRevision: indexing.revision,
            operationKey: randomUUID(),
          });
          const model = "text-embedding-3-large";
          await expect(
            worker.queueKnowledgeIndex(customer.id, indexScope),
          ).rejects.toThrow("store ownership");
          const queued = await worker.queueKnowledgeIndex(owner.id, indexScope);
          await expect(
            worker.queueKnowledgeIndex(owner.id, indexScope),
          ).resolves.toEqual(queued);
          const embedding = Array<number>(768).fill(0.3);
          external.mockImplementationOnce(async (url, options) => {
            expect(String(url)).toBe("https://api.openai.com/v1/embeddings");
            expect(
              new Headers(options?.headers).get("Authorization") ===
                `Bearer ${secret}`,
            ).toBe(true);
            const body = JSON.parse(String(options?.body));
            expect(body).toMatchObject({
              dimensions: 768,
              model,
              input: [source.content],
            });
            expect(String(options?.body)).not.toContain(secret);
            return Response.json({
              id: "fixture-embedding",
              data: [{ index: 0, embedding }],
              usage: {
                prompt_tokens: 15,
              },
            });
          });
          await createService(createScenarioAssembly()).drainKnowledgeIndex();
          const indexRequests = providerRequests();
          expect(indexRequests.slice(replyRequests.length)).toEqual([
            "https://api.openai.com/v1/embeddings",
          ]);
          await createService(createScenarioAssembly()).drainKnowledgeIndex();
          expect(providerRequests()).toEqual(indexRequests);
          const embeddingIndex = `openai:${model}:768:v1`;
          expect(
            await knowledge.source.hasEmbeddingIndex(
              [source.id],
              embeddingIndex,
            ),
          ).toBe(true);
          const chunks = await knowledge.source.searchChunks({
            sourceIds: [source.id],
            embedding,
            topK: 1,
            embeddingIndex,
          });
          expect(chunks).toHaveLength(1);
          expect(chunks[0]).toMatchObject({
            sourceId: source.id,
            text: source.content,
          });
          await expect(
            knowledge.source.searchChunks({
              sourceIds: [source.id],
              embedding,
              topK: 1,
              embeddingIndex: "openai:text-embedding-3-small:768:v1",
            }),
          ).resolves.toEqual([]);
          const indexJournal = (
            await connections.list(owner.id, store.id)
          ).operations.find(
            (entry) => entry.providerWork?.stepKey === "knowledge-index",
          );
          expect(indexJournal).toMatchObject({
            senderId: null,
            senderWalletId: storeWallet,
          });
          expect(indexJournal?.providerWork).toMatchObject({
            eventId: queued.eventId,
            state: "delivered",
            model,
            basis: "rate-card",
            usd: "0.00000195",
          });
          const otherEmployee =
            await subject.ecommerceModuleStoreFindByIdEmployeeCreate.execute(
              owner.id,
              {
                storeId: store.id,
                name: "Other stage employee",
                operationKey: randomUUID(),
              },
            );
          if (otherEmployee.kind !== "create-employee") {
            throw new Error("Expected another store employee");
          }
          await open(otherEmployee.data.id);
          await ecommerce.storesToCrmModuleFunnels.save({
            storeId: store.id,
            funnelId: draft.id,
            expectedRevision: draft.revision,
            name: "Classify and answer",
            kind: "consultation",
            definition: {
              initialStageId: "reply",
              stages: [
                {
                  id: "reply",
                  name: "Reply",
                  defaultAssigneeSubjectId: assigneeId,
                  instruction: "Use the scoped phone reference.",
                  operations: [
                    "tool-selection",
                    "compression",
                    "knowledge-search",
                  ],
                  actions: [],
                },
              ],
            },
          });
          const followUp = await subject.customerWork.execute(customer.id, {
            operation: "ask",
            storeId: store.id,
            offerId: offer.id,
            productId: product.id,
            operationKey: randomUUID(),
          });
          // The manager answers the earlier questions before returning the conversation to the employee.
          const scope = { storeId: store.id, taskId: followUp.taskId };
          const opening = await crm.task.get(scope);
          expect(opening.assigneeId).toBe(assigneeId);
          await subject.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdAssigneeUpdate.execute(
            owner.id,
            {
              ...scope,
              expectedRevision: opening.revision,
              operationKey: randomUUID(),
              assigneeId: owner.id,
            },
          );
          let latestMessageId: string | undefined;
          for (let index = 0; index < 9; index += 1) {
            if (index === 8) {
              await subject.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageCreate.execute(
                owner.id,
                {
                  ...scope,
                  chatId: followUp.chatId,
                  threadId: followUp.threadId,
                },
                {
                  operationKey: randomUUID(),
                  text: "I have checked the earlier warranty questions.",
                },
              );
              const managed = await crm.task.get(scope);
              await subject.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdAssigneeUpdate.execute(
                owner.id,
                {
                  ...scope,
                  expectedRevision: managed.revision,
                  operationKey: randomUUID(),
                  assigneeId,
                },
              );
            }
            const text =
              "Does the phone have a warranty? Question " + (index + 1);
            const operationKey = randomUUID();
            const view = await subject.customerWork.execute(customer.id, {
              operation: "message",
              storeId: store.id,
              taskId: followUp.taskId,
              operationKey,
              text,
            });
            const authored = view.messages.find((entry) => entry.body === text);
            if (!authored) {
              throw new Error("The follow-up message is missing");
            }
            const [link] = await social.threadsToMessages.find({
              params: {
                filters: {
                  and: [
                    { column: "messageId", method: "eq", value: authored.id },
                  ],
                },
              },
            });
            // The fixture shares one SQL transaction, so DEFAULT now() is constant.
            await social.threadsToMessages.update({
              id: link.id,
              data: { createdAt: new Date(Date.now() + index * 1000) },
            });
            latestMessageId = authored.id;
          }
          if (!latestMessageId) {
            throw new Error("Missing follow-up message");
          }
          const latest = await subject.customerWork.pendingForMessage({
            threadId: followUp.threadId,
            messageId: latestMessageId,
          });
          if (!latest) {
            throw new Error("The follow-up message is not queued");
          }
          const usage = {
            prompt_tokens: 30,
            completion_tokens: 12,
          };
          const resultWith = (text: string) =>
            Response.json({
              id: "nested-fixture",
              choices: [{ message: { content: text } }],
              usage,
            });
          external
            .mockImplementationOnce(async (url, options) => {
              return decisionResponse(
                String(url),
                JSON.parse(String(options?.body)),
                "tool",
                "knowledge-search",
                30,
              );
            })
            .mockImplementationOnce(async (url, options) => {
              expect(String(url)).toMatch(/chat\/completions$/);
              expect(String(options?.body)).toContain(
                "Summarize earlier dialogue",
              );
              return resultWith(
                "Earlier questions concerned the phone warranty.",
              );
            })
            .mockImplementationOnce(async (url, options) => {
              expect(String(url)).toMatch(/embeddings$/);
              expect(JSON.parse(String(options?.body))).toMatchObject({
                dimensions: 768,
                input: [
                  expect.stringContaining(
                    "Does the phone have a warranty? Question 9",
                  ),
                ],
              });
              return Response.json({
                id: "nest-embedding",
                data: [{ index: 0, embedding }],
                usage,
              });
            })
            .mockImplementationOnce(async (url, options) => {
              expect(String(url)).toMatch(/chat\/completions$/);
              const body = String(options?.body);
              expect(JSON.parse(body)).not.toHaveProperty("reasoning");
              expect(JSON.parse(body)).toMatchObject({
                model: "gpt-6.2-astra",
                reasoning_effort: "high",
              });
              expect(body).toContain(
                "Earlier questions concerned the phone warranty.",
              );
              expect(JSON.parse(body).messages).toContainEqual({
                role: "system",
                content: `Assigned employee role\n${assignedRole}`,
              });
              expect(body).toContain("Store references");
              return resultWith("The battery warranty is included.");
            });
          const beforeAnswer = await subject.customerWork.view(
            customer.id,
            scope,
          );
          const answered = await worker.dispatch({
            ...latest,
            capability: "text",
          });
          await Promise.all(external.mock.results.map(({ value }) => value));
          expect(answered.state).toBe("delivered");
          const followUpRequests = providerRequests();
          expect(followUpRequests.slice(indexRequests.length).sort()).toEqual(
            [
              decisionUrl,
              completionUrl,
              "https://api.openai.com/v1/embeddings",
              completionUrl,
            ].sort(),
          );
          const answeredView = await subject.customerWork.view(
            customer.id,
            scope,
          );
          expect(
            answeredView.messages
              .filter(
                (entry) =>
                  entry.kind === "operator" &&
                  !beforeAnswer.messages.some(({ id }) => id === entry.id),
              )
              .map((entry) => entry.body),
          ).toEqual(["The battery warranty is included."]);
          const operations = (
            await connections.list(owner.id, store.id)
          ).operations.filter((entry) => entry.taskId === followUp.taskId);
          const steps = operations.flatMap((entry) =>
            entry.providerWork?.stepKey ? [entry.providerWork.stepKey] : [],
          );
          expect(steps.sort()).toEqual([
            "compression",
            "knowledge-search",
            "reply",
            "tool-selection",
          ]);
          const replyHold = operations.find(
            ({ kind, providerWork }) =>
              kind === "reserve" && providerWork?.stepKey === "reply",
          );
          expect(replyHold).toMatchObject({
            state: "settled",
            senderId: null,
            senderWalletId: storeWallet,
            providerWork: {
              eventId: latest.eventId,
              model: "gpt-6.2-astra",
              basis: "rate-card",
              usd: "0.00072",
            },
          });
          expect(
            operations.filter(
              ({ reservationId }) => reservationId === replyHold?.id,
            ),
          ).toEqual([
            expect.objectContaining({
              state: "posted",
              amount: "0.000720000000",
              senderId: null,
              senderWalletId: storeWallet,
            }),
          ]);

          const uncertainMessage = await subject.customerWork.messageFromThread(
            {
              ...input,
              text: "Is the warranty transferable?",
              sourceSystemId: randomUUID(),
            },
          );
          if (!uncertainMessage) {
            throw new Error("Fixture message is not recorded");
          }
          const uncertainRun = await subject.customerWork.pendingForMessage({
            threadId: intake.threadId,
            messageId: uncertainMessage.id,
          });
          if (!uncertainRun) {
            throw new Error("Fixture message is not queued");
          }
          external.mockResolvedValueOnce(
            Response.json(
              {},
              {
                status: 503,
                headers: { "x-request-id": "fixture-unconfirmed" },
              },
            ),
          );
          const uncertain = await worker.dispatch(uncertainRun);
          expect(uncertain.state).toBe("unknown");
          const uncertainRequests = providerRequests();
          expect(uncertainRequests.slice(followUpRequests.length)).toHaveLength(
            1,
          );
          await expect(worker.dispatch(uncertainRun)).resolves.toEqual(
            uncertain,
          );
          const awaiting = (await connections.list(owner.id, store.id))
            .operations;
          const outstanding = awaiting.find(
            ({ operationKey }) => operationKey === `work:${uncertain.id}`,
          );
          expect(outstanding).toMatchObject({
            state: "held",
            providerWork: {
              state: "unknown",
              providerRequestId: "fixture-unconfirmed",
            },
          });
          expect(outstanding?.providerWork?.usd).toBeUndefined();
          expect(
            awaiting.some(
              ({ reservationId }) => reservationId === outstanding?.id,
            ),
          ).toBe(false);
          expect(providerRequests()).toEqual(uncertainRequests);

          const competing =
            await subject.module.subjectsToEcommerceModuleProducts.create({
              data: {
                subjectId: otherEmployee.data.id,
                ecommerceModuleProductId: offer.productId,
                variant: "store-expert",
              },
            });
          const assigned = await crm.task.get(scope);
          const activeFunnel = await crm.task.getFunnel(scope);
          const currentStage = activeFunnel.definition.stages.find(
            ({ id }) => id === assigned.stageId,
          )!;
          const selected = await subject.customerWork.assignStageEmployee(
            assigned,
            currentStage,
          );
          expect(selected.assigneeId).toBe(assigneeId);
          await subject.module.subjectsToEcommerceModuleProducts.delete({
            id: competing.id,
          });
        } finally {
          const responses = external.mock.results.map(({ value }) => value);
          external.mockRestore();
          await Promise.all(responses);
        }
        throw rollback;
      });
    })
    .catch((error) => {
      if (error !== rollback) {
        throw error;
      }
    });
});
