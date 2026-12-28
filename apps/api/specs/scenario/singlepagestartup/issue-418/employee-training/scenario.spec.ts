import {
  connectAgentProvider,
  useOfflineInputCount,
} from "../../../test-utils/agent-provider";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { Table as SocialMessage } from "@sps/social/models/message/backend/repository/database";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import {
  DefaultApp,
  ParseQueryMiddleware,
  RESTController,
  withConsistencyDatabase,
} from "@sps/shared-backend-api";
import { createScenarioAssembly } from "../../../test-utils/assembly";
import { signJwt, verifyJwt } from "@sps/backend-utils";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { createService } from "@sps/rbac/models/execution/backend/app/api/src/lib/bootstrap";
import { isStoreEmployeeTraining } from "@sps/crm/models/task/sdk/model";
import { Handler as CreateMessage } from "@sps/rbac/models/subject/backend/app/api/src/lib/controller/startup/social-module/profile/find-by-id/chat/find-by-id/message/create";
import { Handler as FindChatActions } from "@sps/rbac/models/subject/backend/app/api/src/lib/controller/startup/social-module/profile/find-by-id/chat/find-by-id/action/find";
import { Controller as SubjectController } from "@sps/rbac/models/subject/backend/app/api/src/lib/controller";
import { Service as EmployeeTraining } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/startup/ecommerce/store/training";
import { Service as ChatGrants } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/startup/social-module/chat/grants";
import { Service as ProfileMcpCatalog } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/startup/social-module/profile/mcp/catalog";
import { McpCatalogUnavailable } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/singlepage/social-module/profile/mcp/catalog";
import { Service as ProfileMcpClient } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/startup/social-module/profile/mcp/singlepagestartup-client";
import { Client as McpClient } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  customerWorkAttachmentPath,
  customerWorkReplyFailureNoticeKey,
  route as subjectRoute,
} from "@sps/rbac/models/subject/sdk/model";
import { workAccounts } from "../../../test-utils/work-accounts";
import { route as subjectProfilesRoute } from "@sps/rbac/relations/subjects-to-social-module-profiles/sdk/model";
import type { IChatMessage } from "@sps/social/models/message/sdk/model";
import { route as socialProfilesRoute } from "@sps/social/models/profile/sdk/model";
import { Provider as KvProvider } from "@sps/providers-kv";
import {
  KV_PROVIDER,
  RBAC_JWT_SECRET,
  RBAC_SECRET_KEY,
} from "@sps/shared-utils";

import {
  embeddingResponse,
  useFixtureEmbeddings,
} from "../../../test-utils/knowledge-embeddings";

const secret = "training-employee-fixture-key";
const employeeEmbedding = { secret, model: "text-embedding-3-large" };
useFixtureEmbeddings(employeeEmbedding);

const rollback = new Error("Remove employee training scenario fixtures");
const previousKey = process.env.OPEN_AI_API_KEY;

beforeAll(() => {
  process.env.OPEN_AI_API_KEY = "personal-profile-fixture-key";
});

afterAll(async () => {
  if (previousKey === undefined) {
    delete process.env.OPEN_AI_API_KEY;
  } else {
    process.env.OPEN_AI_API_KEY = previousKey;
  }
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) {
    kv.client.disconnect();
  }
});

it("keeps employee training private and reports insufficient store funds in the training thread", async () => {
  const operation = getDrizzle({}).transaction((tx) =>
    withConsistencyDatabase(tx, async () => {
      const worker = createService(createScenarioAssembly());
      useOfflineInputCount(worker);
      const { rbac, ecommerce, crm, billing, social } = worker.modules;
      const subject = rbac.subject;
      const [owner, buyer] = await Promise.all([
        subject.create({ data: {} }),
        subject.create({ data: {} }),
      ]);
      const store = await ecommerce.store.create({ data: {} });
      await rbac.subjectsToEcommerceModuleStores.create({
        data: {
          subjectId: owner.id,
          ecommerceModuleStoreId: store.id,
          variant: "owner",
        },
      });
      const {
        usd: currency,
        storeWallet,
        open,
      } = await workAccounts(subject, store.id, owner.id);
      const buyerWallet = await open(buyer.id);
      await billing.walletsToCurrencies.applyDelta(
        storeWallet,
        currency.id,
        "25",
      );
      await billing.walletsToCurrencies.applyDelta(
        buyerWallet,
        currency.id,
        "25",
      );

      const created =
        await subject.ecommerceModuleStoreFindByIdEmployeeCreate.execute(
          owner.id,
          {
            storeId: store.id,
            name: "Store employee",
            operationKey: randomUUID(),
          },
        );
      if (created.kind !== "create-employee") {
        throw new Error("Expected the employee's training chat");
      }
      const employee = created.data;
      await connectAgentProvider(
        subject,
        owner.id,
        store.id,
        employee.id,
        secret,
      );
      await open(employee.id);
      const product = await ecommerce.product.create({
        data: { adminTitle: "Marketplace cover", kind: "service" },
      });
      await ecommerce.storesToProducts.create({
        data: { storeId: store.id, productId: product.id, sku: randomUUID() },
      });
      const customerInstruction =
        "Render a marketplace image and close the paid order.";
      const funnel = await ecommerce.storesToCrmModuleFunnels.save({
        storeId: store.id,
        kind: "individual-service",
        name: "Marketplace cover",

        definition: {
          initialStageId: "render-cover",
          stages: [
            {
              id: "render-cover",
              defaultAssigneeSubjectId: employee.id,
              name: "Render cover",
              instruction: customerInstruction,
              output: "image",
              operations: ["request-routing"],
              actions: [
                {
                  id: "close-customer-task",
                  name: "Complete customer work",
                  actors: ["ai"],
                  evidence: ["model-result"],
                  outcome: "completed",
                },
              ],
            },
          ],
        },
      });
      await ecommerce.storesToProductsToCrmModuleFunnels.assign({
        storeId: store.id,
        productId: product.id,
        funnelId: funnel.id,
      });
      let revision = funnel.revision;
      const saveFunnel = async (definition: typeof funnel.definition) => {
        const updated = await ecommerce.storesToCrmModuleFunnels.save({
          storeId: store.id,
          funnelId: funnel.id,
          expectedRevision: revision,
          kind: funnel.kind,
          name: funnel.name,
          bindings: funnel.bindings,
          definition,
        });
        revision = updated.revision;
        return updated;
      };
      const employeeRole =
        "Reply as a furniture specialist. ".repeat(140) +
        "Final training role sentence.";
      await social.profile.update({
        id: employee.profileId,
        data: { description: { en: employeeRole } },
      });
      const chat = await social.chat.findById({ id: employee.chatId });
      if (!chat) {
        throw new Error("Expected the employee's training chat");
      }
      const scope = await subject.storeEmployees.scopeForChat(owner.id, chat);
      const route = new Hono();
      route.get(
        "/subjects/:id/profiles/:socialModuleProfileId/chats/:socialModuleChatId/actions",
        (context, next) => new FindChatActions(subject).execute(context, next),
      );
      route.post(
        "/subjects/:id/profiles/:socialModuleProfileId/chats/:socialModuleChatId/threads/:socialModuleThreadId/messages",
        (context, next) => new CreateMessage(subject).execute(context, next),
      );
      const threadRequest = {
        storeId: store.id,
        subjectId: employee.id,
        title: "Каталог",
        operationKey: randomUUID(),
      };
      const createNamedThread = () =>
        subject.storeEmployees.createThread(owner.id, threadRequest);
      const failedPlacement = jest
        .spyOn(subject.modules.social.chatsToThreads, "create")
        .mockRejectedValueOnce(new Error("Interrupted thread placement"));
      try {
        await expect(
          tx.transaction((savepoint) =>
            withConsistencyDatabase(savepoint, createNamedThread),
          ),
        ).rejects.toThrow("Interrupted thread placement");
      } finally {
        failedPlacement.mockRestore();
      }
      const named = await createNamedThread();
      const ownerAccess = await signJwt(
        { subjectId: owner.id, type: "access", lifetimeInSeconds: 600 },
        RBAC_JWT_SECRET!,
      );
      const sendTo = async (
        threadId: string,
        description: string,
        ...attachments: File[]
      ) => {
        const endpoint = `/subjects/${owner.id}/profiles/${scope.actorProfileId}/chats/${chat.id}/threads/${threadId}/messages`;
        const form = new FormData();
        form.set(
          "data",
          JSON.stringify({ description, sourceSystemId: randomUUID() }),
        );
        for (const attachment of attachments) {
          form.append("files", attachment);
        }
        const response = await route.request(endpoint, {
          method: "POST",
          headers: { Authorization: `Bearer ${ownerAccess}` },
          body: form,
        });
        if (!response.ok) {
          throw new Error(await response.text());
        }
        const { data } = (await response.json()) as { data: IChatMessage };
        expect(data.metadata).not.toHaveProperty("employeeTrainingReplyImage");
        return data;
      };
      const send = (description: string, ...files: File[]) =>
        sendTo(named.threadId, description, ...files);
      const imageFile = async (background: string) => {
        const bytes = await sharp({
          create: { width: 600, height: 300, channels: 3, background },
        })
          .png()
          .toBuffer();
        return new File([Uint8Array.from(bytes)], "reference.png", {
          type: "image/png",
        });
      };
      const learnedFact = "Стул серии М13 сделан из ясеня.";
      const question =
        "Из какого материала сделан стул серии М13 и какого цвета приложенная обложка?";
      const savedMessage = await sendTo(
        employee.threadId,
        `Запомни ${learnedFact}`,
      );
      const separateQuestion = "Как подготовиться к отдельному совещанию?";
      const separate = await sendTo(
        employee.threadId,
        separateQuestion,
        await imageFile("#ff00ff"),
      );
      const [origin] = await social.messagesToKnowledgeModuleSources.find({
        params: {
          filters: {
            and: [
              { column: "messageId", method: "eq", value: savedMessage.id },
            ],
          },
        },
      });
      const indexed = await worker.modules.knowledge.source.findById({
        id: origin.knowledgeModuleSourceId,
      });
      expect(indexed?.indexedContentHash).toBe(indexed?.contentHash);
      expect(indexed?.lastIndexedAt).toBeTruthy();

      const fileOnly = await send(
        "",
        new File(["Вложение без запроса"], "reference.txt", {
          type: "text/plain",
        }),
      );
      await expect(
        subject.customerWork.pendingForMessage({
          messageId: fileOnly.id,
          threadId: named.threadId,
        }),
      ).resolves.toBeNull();

      const model = "gpt-6.2-astra";
      const pendingMessage = async (messageId: string) => {
        const pending = await subject.customerWork.pendingForMessage({
          messageId,
          threadId: named.threadId,
        });
        if (!pending) {
          throw new Error("Expected private training work");
        }
        return pending;
      };
      const attachmentText = "Высота сиденья кресла М13 составляет 450 мм.";
      const message = await send(
        question,
        new File([attachmentText], "specification.txt", { type: "text/plain" }),
        await imageFile("#ff0000"),
      );
      const pending = await pendingMessage(message.id);
      const defaultWork = await subject.customerWork.pendingForMessage({
        threadId: employee.threadId,
        messageId: separate.id,
      });
      expect(defaultWork?.taskId).toBeTruthy();
      expect(defaultWork?.taskId).not.toBe(pending.taskId);
      await expect(
        subject.customerWork.pendingForMessage({
          threadId: named.threadId,
          messageId: separate.id,
        }),
      ).resolves.toBeNull();
      const taskScope = { storeId: store.id, taskId: pending.taskId };
      const task = await crm.task.get(taskScope);
      expect(isStoreEmployeeTraining(task.openingKey)).toBe(true);
      expect(task).toMatchObject({
        customerId: owner.id,
        assigneeId: employee.id,
        funnelId: funnel.id,
        productId: null,
        offerId: null,
        orderId: null,
      });
      await expect(
        subject.customerWork.viewForThread(owner.id, named.threadId),
      ).rejects.toThrow("Not Found");
      await expect(
        subject.ecommerceModuleStoreFindByIdCrmModuleTaskFindById.execute(
          owner.id,
          taskScope,
        ),
      ).rejects.toThrow("Not Found");
      const regularTasks = await crm.task.list({ storeId: store.id });
      expect(regularTasks.items).toEqual([]);

      const balance = async (walletId: string) =>
        Number(await billing.walletsToCurrencies.total(walletId, currency.id));
      const replyInThread = async (
        key: string,
        text: string,
        failure = false,
      ) => {
        const [response] = await social.message.find({
          params: {
            filters: {
              and: [
                {
                  column: "workReplyKey",
                  method: "eq",
                  value: failure
                    ? customerWorkReplyFailureNoticeKey(key)
                    : `execution:${key}`,
                },
              ],
            },
          },
        });
        expect(response.description).toBe(text);
        const [placed] = await social.threadsToMessages.find({
          params: {
            filters: {
              and: [{ column: "messageId", method: "eq", value: response.id }],
            },
          },
        });
        expect(placed.threadId).toBe(named.threadId);
      };
      const reply = "Стул М13 сделан из ясеня.";
      const followUpQuestion = "Какого цвета фон на последней фотографии?";
      const followUpReply = "Каркас М13 изготовлен из ясеня.";
      const inFlight: { followUp?: typeof pending } = {};
      const providerFetch = jest
        .spyOn(globalThis, "fetch")
        .mockImplementation(async (url, options) => {
          if (String(url).endsWith("/embeddings")) {
            return embeddingResponse(url, options, employeeEmbedding);
          }
          if (String(url).endsWith("/responses/input_tokens")) {
            return Response.json({
              object: "response.input_tokens",
              input_tokens: 500,
            });
          }
          expect(String(url)).toBe("https://api.openai.com/v1/responses");
          expect(new Headers(options?.headers).get("Authorization")).toBe(
            `Bearer ${secret}`,
          );
          const body = String(options?.body);
          const request = JSON.parse(body);
          expect(request.model).toBe(model);
          expect(request.reasoning.effort).toBe("high");
          const messages = request.input;
          expect(messages).toContainEqual({
            role: "system",
            content: `Assigned employee role\n${employeeRole}`,
          });
          const userInput = messages
            .filter((message: { role: string }) => message.role === "user")
            .at(-1);
          const parts = userInput?.content;
          expect(Array.isArray(parts)).toBe(true);
          expect(parts[0].text).toContain(
            inFlight.followUp ? followUpQuestion : question,
          );
          const photo = parts.at(-1);
          expect(photo.type).toBe("input_image");
          const urlData = photo.image_url;
          expect(urlData).toMatch(/^data:image\/png;base64,/);
          const image = Buffer.from(urlData.split(",")[1], "base64");
          expect(await sharp(image).metadata()).toMatchObject({
            format: "png",
            width: 600,
            height: 300,
          });
          const [red, , blue] = await sharp(image)
            .resize(1, 1)
            .raw()
            .toBuffer();
          expect(inFlight.followUp ? blue : red).toBeGreaterThan(245);
          expect(inFlight.followUp ? red : blue).toBeLessThan(10);
          if (!inFlight.followUp) {
            expect(parts).toHaveLength(3);
            expect(parts[1]).toMatchObject({
              type: "input_file",
              filename: "specification.txt",
            });
            expect(
              Buffer.from(
                parts[1].file_data.split(",")[1],
                "base64",
              ).toString(),
            ).toBe(attachmentText);
          } else {
            expect(parts).toHaveLength(2);
          }
          expect(body).not.toContain("Вложение без запроса");
          expect(body).not.toContain(separateQuestion);
          expect(body).toContain(learnedFact);
          expect(body).not.toContain(customerInstruction);
          expect(body).not.toContain("close-customer-task");
          expect(body).not.toContain("request-routing");
          let answer = followUpReply;
          if (!inFlight.followUp) {
            expect(body).toContain(question);
            const newer = await saveFunnel({
              ...funnel.definition,
              goal: "Answer from the manager’s employee reference material.",
            });
            const uploaded = await send("", await imageFile("#0000ff"));
            await expect(
              subject.customerWork.pendingForMessage({
                messageId: uploaded.id,
                threadId: named.threadId,
              }),
            ).resolves.toBeNull();
            // Previous installations stored a single private object under customerWorkMedia.
            const source = await social.message.findById({ id: uploaded.id });
            const [file] = source?.metadata?.customerWorkAttachments as {
              id: string;
              mimeType: string;
              digest: string;
            }[];
            await tx
              .update(SocialMessage)
              .set({
                metadata: {
                  customerWorkMedia: {
                    id: file.id,
                    mimeType: file.mimeType,
                    digest: file.digest,
                  },
                },
              })
              .where(eq(SocialMessage.id, uploaded.id));
            const second = await send(followUpQuestion);
            const savedQuestion = await social.message.findById({
              id: second.id,
            });
            expect(savedQuestion?.metadata?.employeeTrainingReplyImage).toEqual(
              { id: file.id, digest: file.digest, messageId: uploaded.id },
            );
            const next = await pendingMessage(second.id);
            inFlight.followUp = next;
            expect(next.taskId).toBe(pending.taskId);
            const nextTask = await crm.task.get({
              ...taskScope,
              taskId: next.taskId,
            });
            expect(nextTask.funnelId).toBe(newer.id);
            expect(await pendingMessage(message.id)).toEqual(pending);
            answer = reply;
          } else {
            expect(body).toContain(followUpQuestion);
          }
          return Response.json({
            id: `mock-training-reply-${randomUUID()}`,
            status: "completed",
            output: [
              {
                type: "message",
                role: "assistant",
                content: [{ type: "output_text", text: answer }],
              },
            ],
            usage: { input_tokens: 100, output_tokens: 25 },
          });
        });
      let executionId: string;
      try {
        const result = await worker.dispatch(pending);
        await Promise.all(providerFetch.mock.results.map(({ value }) => value));
        expect(result.state).toBe("delivered");
        executionId = result.id;
        await replyInThread(executionId, reply);
        if (!inFlight.followUp) {
          throw new Error(
            "Expected a second training message after editing the funnel",
          );
        }
        await send("", await imageFile("#00ff00"));
        const replay = await worker.dispatch(pending);
        expect(replay.id).toBe(result.id);
        const followUp = await worker.dispatch(inFlight.followUp);
        await Promise.all(providerFetch.mock.results.map(({ value }) => value));
        expect(followUp.state).toBe("delivered");
        await replyInThread(followUp.id, followUpReply);

        const stock = "M13: 18 стульев на складе";
        const callStock = jest.fn(async ({ sku }: { sku: string }) => {
          if (sku === "M14") {
            return {
              isError: true,
              content: [
                { type: "text" as const, text: "private inventory diagnostic" },
              ],
            };
          }
          expect(sku).toBe("M13");
          return {
            content: [{ type: "text" as const, text: stock }],
            structuredContent: {
              available: 18,
              privateReference: "private supplier code",
            },
          };
        });
        const exchange = async (
          _url: Parameters<typeof fetch>[0],
          options?: RequestInit,
        ) => {
          const token = JSON.parse(String(options?.body)).subject_token;
          const claims = await verifyJwt(token, RBAC_JWT_SECRET!, {
            type: "access",
          });
          expect(claims.subject).toEqual({ id: owner.id });
          return Response.json({
            access_token: "employee-mcp-token",
            token_type: "Bearer",
            scope: "mcp",
            expires_in: 60,
          });
        };
        const connected = new Set<McpClient>();
        let catalogAvailable = false;
        const catalog = new ProfileMcpCatalog(
          new ProfileMcpClient({
            mcpUrl: "https://mcp.example.test/mcp",
            exchangeSecret: "test-exchange",
            fetch: exchange as typeof fetch,
            createWireClient: async ({ accessToken }) => {
              expect(accessToken).toBe("employee-mcp-token");
              const mcpServer = new McpServer({ name: "stock", version: "1" });
              mcpServer.registerTool(
                "catalog_stock",
                {
                  description: "Read product availability",
                  inputSchema: { sku: z.string() },
                },
                callStock,
              );
              const mcpClient = new McpClient({
                name: "employee",
                version: "1",
              });
              const [clientTransport, serverTransport] =
                InMemoryTransport.createLinkedPair();
              await mcpServer.connect(serverTransport);
              await mcpClient.connect(clientTransport);
              connected.add(mcpClient);
              mcpClient.onclose = () => connected.delete(mcpClient);
              return {
                listTools: async () => {
                  if (!catalogAvailable) {
                    throw Object.assign(new Error("MCP unavailable"), {
                      code: "ECONNREFUSED",
                    });
                  }
                  return mcpClient.listTools();
                },
                callTool: (params, _schema, options) =>
                  mcpClient.callTool(params, undefined, options),
                close: async () => {
                  await mcpClient.close();
                  await mcpServer.close();
                },
              };
            },
          }),
        );
        await social.profile.update({
          id: employee.profileId,
          data: { allowedMcpServerIds: ["singlepagestartup"] },
        });
        const openTools = jest
          .spyOn(subject, "socialModuleProfileMcpCatalogOpen")
          .mockImplementation((options) => catalog.open(options));
        const stockQuestion = await send("Проверь на складе остаток М13.");
        const stockRun = await pendingMessage(stockQuestion.id);
        const callsBeforeMcp = providerFetch.mock.calls.filter(([url]) =>
          /\/(?:chat\/completions|responses)$/.test(String(url)),
        ).length;
        try {
          const beforeDiscovery = await balance(storeWallet);
          const beforeDiscoveryOperations = (
            await subject.providerConnections.list(owner.id, store.id)
          ).operations;
          await expect(worker.dispatch(stockRun)).rejects.toBeInstanceOf(
            McpCatalogUnavailable,
          );
          expect(
            await subject.customerWork.pendingForMessage({
              messageId: stockQuestion.id,
              threadId: named.threadId,
            }),
          ).toMatchObject({ eventId: stockRun.eventId });
          expect(connected.size).toBe(0);
          expect(await balance(storeWallet)).toBe(beforeDiscovery);
          expect(
            (await subject.providerConnections.list(owner.id, store.id))
              .operations,
          ).toEqual(beforeDiscoveryOperations);
          expect(
            providerFetch.mock.calls.filter(([url]) =>
              /\/(?:chat\/completions|responses)$/.test(String(url)),
            ),
          ).toHaveLength(callsBeforeMcp);
          catalogAvailable = true;
          await providerFetch.withImplementation(
            async (url, options) => {
              if (String(url).endsWith("/embeddings")) {
                return embeddingResponse(url, options, employeeEmbedding);
              }
              expect(String(url)).toBe("https://api.openai.com/v1/responses");
              const body = JSON.parse(String(options?.body));
              expect(body.store).toBe(false);
              const previous = body.input.at(-1);
              let output;
              if (body.tools) {
                const repeat = previous.type === "function_call_output";
                expect(body.tools).toEqual([
                  expect.objectContaining({
                    type: "function",
                    strict: false,
                    name: expect.stringMatching(
                      /^singlepagestartup_catalog_stock_/,
                    ),
                    parameters: expect.objectContaining({ required: ["sku"] }),
                  }),
                ]);
                if (repeat) {
                  expect(previous).toMatchObject({
                    call_id: "lookup",
                    output: expect.stringContaining(stock),
                  });
                  expect(body.input).toContainEqual(
                    expect.objectContaining({
                      type: "reasoning",
                      id: "rs_lookup",
                      encrypted_content: "opaque lookup state",
                    }),
                  );
                }
                const callId = repeat ? "lookup-next" : "lookup";
                output = [
                  {
                    type: "reasoning",
                    id: "rs_" + callId,
                    encrypted_content: "opaque lookup state",
                    summary: [],
                  },
                  {
                    type: "function_call",
                    id: "fc_" + callId,
                    call_id: callId,
                    name: body.tools[0].name,
                    arguments: JSON.stringify({ sku: repeat ? "M14" : "M13" }),
                  },
                ];
              } else {
                expect(previous).toMatchObject({
                  type: "function_call_output",
                  call_id: "lookup-next",
                  output: expect.stringContaining('"isError":true'),
                });
                output = [
                  {
                    type: "message",
                    content: [{ type: "output_text", text: stock }],
                  },
                ];
              }
              return Response.json({
                id: randomUUID(),
                status: "completed",
                output,
                usage: { input_tokens: 100, output_tokens: 25 },
              });
            },
            async () => {
              const result = await worker.dispatch(stockRun);
              expect(result.state).toBe("delivered");
              await replyInThread(result.id, stock);
              await expect(worker.dispatch(stockRun)).resolves.toEqual(result);
            },
          );
          expect(callStock).toHaveBeenCalledTimes(2);
          expect(connected.size).toBe(0);
          const traces = await social.action.find({
            params: {
              filters: {
                and: [
                  {
                    column: "payload->>runId",
                    method: "eq",
                    value: stockRun.eventId,
                  },
                ],
              },
            },
          });
          expect(traces).toHaveLength(1);
          const [trace] = traces;
          const readActions = async (threadId: string) => {
            const response = await route.request(
              `/subjects/${owner.id}/profiles/${scope.actorProfileId}/chats/${chat.id}/actions?socialModuleThreadId=${threadId}`,
              {
                headers: { Authorization: `Bearer ${ownerAccess}` },
              },
            );
            expect(response.status).toBe(200);
            return (
              (await response.json()) as { data: { id: string }[] }
            ).data.map(({ id }) => id);
          };
          expect(await readActions(named.threadId)).toContain(trace.id);
          expect(await readActions(employee.threadId)).not.toContain(trace.id);
          expect(trace?.payload).toMatchObject({
            runId: stockRun.eventId,
            triggerMessageId: stockQuestion.id,
            replySocialProfileId: employee.profileId,
            status: "failed",
            steps: [
              {
                serverId: "singlepagestartup",
                toolName: "catalog_stock",
                status: "succeeded",
                parameters: { sku: "M13" },
                resultSummary: { available: 18 },
              },
              {
                serverId: "singlepagestartup",
                toolName: "catalog_stock",
                status: "failed",
                parameters: { sku: "M14" },
                errorCode: "tool_error",
              },
            ],
          });
          expect(JSON.stringify(trace?.payload)).not.toMatch(
            /private supplier|private inventory|Bearer|privateReference/,
          );
          const placement = {
            params: {
              filters: {
                and: [
                  {
                    column: "actionId",
                    method: "eq" as const,
                    value: trace.id,
                  },
                ],
              },
            },
          };
          expect(await social.threadsToActions.find(placement)).toEqual([
            expect.objectContaining({ threadId: named.threadId }),
          ]);
          expect(await social.chatsToActions.find(placement)).toEqual([
            expect.objectContaining({ chatId: chat.id }),
          ]);
          expect(await social.profilesToActions.find(placement)).toEqual([
            expect.objectContaining({ profileId: employee.profileId }),
          ]);
          const charges = (
            await worker.findForTask({ taskId: stockRun.taskId })
          ).filter(({ eventId }) => eventId === stockRun.eventId);
          expect(
            await Promise.all(
              charges.map(async ({ id, stepKey, state }) => ({
                stepKey,
                state,
                paid: (await worker.transactionIds(id)).has("payout"),
              })),
            ),
          ).toEqual(
            expect.arrayContaining([
              { stepKey: "mcp-tools-1", state: "delivered", paid: true },
              { stepKey: "mcp-tools-2", state: "delivered", paid: true },
              { stepKey: "reply", state: "delivered", paid: true },
            ]),
          );
        } finally {
          openTools.mockRestore();
          await social.profile.update({
            id: employee.profileId,
            data: { allowedMcpServerIds: [] },
          });
        }
        const paidCalls = callsBeforeMcp + 3;

        const remaining = await billing.walletsToCurrencies.total(
          storeWallet,
          currency.id,
        );
        await billing.walletsToCurrencies.applyDelta(
          storeWallet,
          currency.id,
          "-" + remaining,
        );
        const unaffordable = await send("Уточни размер сиденья.");
        const unaffordableRun = await pendingMessage(unaffordable.id);
        const ordinaryQuestion =
          await subject.customerWork.contextForRun(unaffordableRun);
        expect(ordinaryQuestion.inputAttachments).toEqual([]);
        const beforeTooSmall = await balance(storeWallet);
        const beforeOperations = (
          await subject.providerConnections.list(owner.id, store.id)
        ).operations;
        const declined = await worker.dispatch(unaffordableRun);
        expect(declined).toEqual({
          id: unaffordableRun.eventId,
          state: "delivered",
        });
        await replyInThread(
          declined.id,
          "На счёте магазина недостаточно средств для ответа. Пополните счёт магазина в USD и отправьте сообщение ещё раз.",
          true,
        );
        expect(
          providerFetch.mock.calls.filter(([url]) =>
            /\/(?:chat\/completions|responses)$/.test(String(url)),
          ),
        ).toHaveLength(paidCalls);
        expect(await balance(storeWallet)).toBe(beforeTooSmall);
        expect(
          (await subject.providerConnections.list(owner.id, store.id))
            .operations,
        ).toEqual(beforeOperations);

        await billing.walletsToCurrencies.applyDelta(
          storeWallet,
          currency.id,
          "1",
        );
        const third = await send("Что ещё известно о М13?");
        const resumed = await pendingMessage(third.id);
        const answer = "Высота сиденья М13 составляет 450 мм.";
        await providerFetch.withImplementation(
          async (url, options) => {
            if (String(url).endsWith("/embeddings")) {
              return embeddingResponse(url, options, employeeEmbedding);
            }
            expect(String(url)).toBe(
              "https://api.openai.com/v1/chat/completions",
            );
            expect(String(options?.body)).toContain("Что ещё известно о М13?");
            return Response.json({
              id: "resumed-training-reply",
              choices: [
                {
                  message: { role: "assistant", content: answer },
                  finish_reason: "stop",
                },
              ],
              usage: { prompt_tokens: 100, completion_tokens: 25 },
            });
          },
          async () => {
            const firstCall = providerFetch.mock.results.length;
            const delivered = await worker.dispatch(resumed);
            await Promise.all(
              providerFetch.mock.results
                .slice(firstCall)
                .map(({ value }) => value),
            );
            expect(delivered.state).toBe("delivered");
            await replyInThread(delivered.id, answer);
          },
        );
        expect(await balance(storeWallet)).toBeLessThan(1);
        expect(
          await subject.customerWork.pendingForMessage({
            messageId: third.id,
            threadId: named.threadId,
          }),
        ).toBeNull();
      } finally {
        providerFetch.mockRestore();
      }

      const finished = await crm.task.get(taskScope);
      expect(finished).toMatchObject({
        status: "active",
        orderId: null,
        outcome: null,
      });
      expect(await balance(storeWallet)).toBeLessThan(25);
      expect(await balance(buyerWallet)).toBe(25);
      const execution = await worker.findExecution(executionId);
      expect(execution).toMatchObject({
        state: "delivered",
        requesterId: owner.id,
        taskId: task.id,
        model,
        terms: { inputUsdPerMillion: "8", outputUsdPerMillion: "40" },
        result: {
          usage: {
            basis: "rate-card",
            inputTokens: 100,
            outputTokens: 25,
            usd: "0.0018",
          },
        },
      });
      throw rollback;
    }),
  );
  try {
    await operation;
  } catch (error) {
    if (error !== rollback) {
      throw error;
    }
    return;
  }
  throw new Error("The employee training fixture was not rolled back");
});

it("manages the employee profile and keeps training attachments in its private Social chat", async () => {
  const jwtSecret = RBAC_JWT_SECRET;
  if (!jwtSecret || !RBAC_SECRET_KEY) {
    throw new Error("The scenario needs the fixture RBAC configuration");
  }
  const operation = getDrizzle({}).transaction((tx) =>
    withConsistencyDatabase(tx, async () => {
      const { rbac, ecommerce, crm, social } = createService(
        createScenarioAssembly(),
      ).modules;
      const subject = rbac.subject;
      const [owner, buyer] = await Promise.all([
        subject.create({ data: {} }),
        subject.create({ data: {} }),
      ]);
      const identity = await rbac.identity.create({
        data: { email: `training-${owner.id}@example.test` },
      });
      await rbac.subjectsToIdentities.create({
        data: { subjectId: owner.id, identityId: identity.id },
      });
      const store = await ecommerce.store.create({ data: {} });
      await rbac.subjectsToEcommerceModuleStores.create({
        data: {
          subjectId: owner.id,
          ecommerceModuleStoreId: store.id,
          variant: "owner",
        },
      });
      const createEmployee = {
        kind: "create-employee" as const,
        employee: {
          storeId: store.id,
          name: "Редактор",
          operationKey: randomUUID(),
        },
      };
      const created =
        await subject.ecommerceModuleStoreFindByIdEmployeeCreate.execute(
          owner.id,
          createEmployee.employee,
        );
      if (created.kind !== "create-employee") {
        throw new Error("Expected an employee and staff conversation");
      }
      await expect(
        subject.ecommerceModuleStoreFindByIdEmployeeCreate.execute(
          owner.id,
          createEmployee.employee,
        ),
      ).resolves.toEqual(created);
      const { id, profileId, chatId, threadId } = created.data;
      await connectAgentProvider(subject, owner.id, store.id, id, secret);
      const employeeScope = { storeId: store.id, subjectId: id };
      const initial =
        await subject.ecommerceModuleStoreFindByIdEmployeeFindById.execute(
          owner.id,
          employeeScope,
        );
      const actorProfile = initial.training?.actorProfile;
      expect(initial).toMatchObject({
        id,
        canTrain: true,
        training: { profileId, chatId, threadId },
      });
      if (!actorProfile) {
        throw new Error("Expected the manager's profile in the staff chat");
      }
      await expect(
        subject.ecommerceModuleStoreFindByIdEmployeeFindById.execute(
          buyer.id,
          employeeScope,
        ),
      ).rejects.toThrow("Permission");

      const buyerProfile = await social.profile.create({ data: {} });
      await rbac.subjectsToSocialModuleProfiles.create({
        data: { subjectId: buyer.id, socialModuleProfileId: buyerProfile.id },
      });
      const shopperChat = await subject.chatOwnership.create(buyer.id, {
        variant: "customer-work",
      });
      const shopperThread = await social.thread.create({ data: {} });
      const funnel = await ecommerce.storesToCrmModuleFunnels.save({
        storeId: store.id,
        kind: "consultation",
        name: "Customer consultation",
        definition: {
          initialStageId: "answer",
          stages: [{ id: "answer", name: "Answer", actions: [] }],
        },
      });
      const task = await crm.task.open({
        storeId: store.id,
        funnelId: funnel.id,
        customerId: buyer.id,
        actorId: buyer.id,
        operationKey: randomUUID(),
      });
      await crm.task.assign({
        storeId: store.id,
        taskId: task.id,
        actorId: owner.id,
        expectedRevision: task.revision,
        operationKey: randomUUID(),
        assigneeId: id,
        assigneeKind: "ai",
      });
      await social.chatsToThreads.create({
        data: { chatId: shopperChat.id, threadId: shopperThread.id },
      });
      await social.chatsToCrmModuleTasks.create({
        data: { chatId: shopperChat.id, crmModuleTaskId: task.id },
      });
      const grants = new ChatGrants(subject);
      for (const [memberId, memberSubjectId] of [
        [buyerProfile.id, buyer.id],
        [actorProfile.id, owner.id],
        [profileId, id],
      ]) {
        await social.profilesToChats.create({
          data: { chatId: shopperChat.id, profileId: memberId },
        });
        await grants.grantScoped(memberSubjectId, shopperChat.id);
      }
      const tasks =
        await subject.ecommerceModuleStoreFindByIdCrmModuleTaskFind.execute(
          owner.id,
          {
            storeId: store.id,
            assigneeId: id,
            current: true,
            includeStageNames: true,
          },
        );
      expect(tasks.items).toEqual([
        expect.objectContaining({
          id: task.id,
          stageName: "Answer",
          status: task.status,
        }),
      ]);
      await expect(
        subject.customerWork.assertChatAccess({
          subjectId: buyer.id,
          chatId: shopperChat.id,
          threadId: shopperThread.id,
          edit: false,
        }),
      ).resolves.toBeUndefined();
      await expect(
        subject.customerWork.assertChatAccess({
          subjectId: owner.id,
          chatId: shopperChat.id,
          threadId: shopperThread.id,
          edit: false,
        }),
      ).resolves.toBe("staff");
      await expect(
        subject.customerWork.assertChatAccess({
          subjectId: owner.id,
          chatId: shopperChat.id,
          edit: true,
          settingsOperation: "update-chat",
        }),
      ).resolves.toMatchObject({
        staff: true,
        taskChatScope: expect.objectContaining({ chatId: shopperChat.id }),
      });
      await expect(
        subject.customerWork.assertChatAccess({
          subjectId: buyer.id,
          chatId: shopperChat.id,
          edit: true,
          settingsOperation: "delete-chat",
        }),
      ).rejects.toThrow("conversation must be preserved");
      await expect(
        subject.customerWork.assertChatAccess({
          subjectId: owner.id,
          chatId,
          threadId: shopperThread.id,
          edit: false,
        }),
      ).rejects.toThrow("Not Found");

      const app = new DefaultApp(
        {} as never,
        new SubjectController(subject),
        {} as never,
      );
      app.useRoutes();
      const profileRelationApp = new DefaultApp(
        {} as never,
        new RESTController(rbac.subjectsToSocialModuleProfiles),
        {} as never,
      );
      profileRelationApp.hono.use(new ParseQueryMiddleware().init());
      profileRelationApp.useRoutes();
      const browser = new Hono()
        .route(subjectRoute, app.hono)
        .route(subjectProfilesRoute, profileRelationApp.hono);
      const request = async (
        actorId: string,
        path: string,
        method = "GET",
        data?: object,
        expectSuccess = true,
      ) => {
        const accessToken = await signJwt(
          { subjectId: actorId, type: "access", lifetimeInSeconds: 60 },
          jwtSecret,
        );
        const body =
          data instanceof FormData ? data : data && JSON.stringify({ data });
        const response = await browser.request(path, {
          method,
          headers: {
            Authorization: `Bearer ${accessToken}`,
            ...(typeof body === "string" && {
              "content-type": "application/json",
            }),
          },
          body,
        });
        if (expectSuccess && !response.ok) {
          const details = await response.text();
          throw new Error(
            `${method} ${path} returned ${response.status}. ${details}`,
          );
        }
        return response;
      };
      const manualText = "Фотографируйте каркас на сером фоне.";
      const manualSummary = "В инструкции указан серый фон.";
      let syntheses = 0;
      let expectedEmbedding: typeof employeeEmbedding | undefined =
        employeeEmbedding;
      const staffChatPath = `${subjectRoute}/${owner.id}/social-module/profiles/${actorProfile.id}/chats/${chatId}`;
      const staffProfilePath = `${staffChatPath}/profiles/${profileId}`;
      const shopperProfilePath = `${subjectRoute}/${buyer.id}/social-module/profiles/${buyerProfile.id}/chats/${shopperChat.id}/profiles/${profileId}`;
      const network = jest
        .spyOn(globalThis, "fetch")
        .mockImplementation(async (url, options) => {
          const destination = new URL(String(url));
          const { pathname } = destination;
          if (pathname === subjectProfilesRoute) {
            expect(new Headers(options?.headers).has("X-RBAC-SECRET-KEY")).toBe(
              true,
            );
            return browser.request(destination, options);
          }
          const requestingProfileId = [actorProfile.id, buyerProfile.id].find(
            (memberId) => pathname === `${socialProfilesRoute}/${memberId}`,
          );
          if (requestingProfileId) {
            expect(options?.method ?? "GET").toBe("GET");
            const data = await social.profile.findById({
              id: requestingProfileId,
            });
            return Response.json({ data });
          }
          if (pathname === `${socialProfilesRoute}/${profileId}`) {
            expect(new Headers(options?.headers).has("X-RBAC-SECRET-KEY")).toBe(
              true,
            );
            if (options?.method === "PATCH") {
              expect(options.body).toBeInstanceOf(FormData);
              const form = options.body as FormData;
              const data = JSON.parse(String(form.get("data")));
              const profile = await social.profile.update({
                id: profileId,
                data,
              });
              return Response.json({ data: profile });
            }
            expect(options?.method ?? "GET").toBe("GET");
            return Response.json({
              data: await social.profile.findById({ id: profileId }),
            });
          }
          if (pathname === "/v1/chat/completions") {
            expect(destination.origin).toBe("https://api.openai.com");
            expect(
              new Headers(options?.headers).get("authorization") ===
                `Bearer ${secret}`,
            ).toBe(true);
            const payload = JSON.parse(String(options?.body));
            expect(payload.model).toBe("gpt-4.1-mini");
            expect(JSON.stringify(payload.messages)).toContain(manualText);
            syntheses++;
            return Response.json({
              id: randomUUID(),
              choices: [
                { finish_reason: "stop", message: { content: manualSummary } },
              ],
              usage: { prompt_tokens: 100, completion_tokens: 10 },
            });
          }
          if (pathname.endsWith("/embeddings")) {
            return embeddingResponse(url, options, expectedEmbedding);
          }
          throw new Error(
            `Unexpected network pathname in staff chat fixture. ${pathname}`,
          );
        });
      try {
        const createThreadPath = `${subjectRoute}/${owner.id}/ecommerce-module/stores/${employeeScope.storeId}/employees/${employeeScope.subjectId}/social-module/threads`;
        const threadInput = { title: "Инструкции", operationKey: randomUUID() };
        const newlyCreated = await request(
          owner.id,
          createThreadPath,
          "POST",
          threadInput,
        );
        const newThreadId = (await newlyCreated.json()).data.data.threadId;
        expect(newThreadId).not.toBe(threadId);
        const replay = await request(
          owner.id,
          createThreadPath,
          "POST",
          threadInput,
        );
        expect((await replay.json()).data.data.threadId).toBe(newThreadId);
        const threadListPath = `${subjectRoute}/${owner.id}/social-module/chats/${chatId}/threads`;
        const filtered = await request(
          owner.id,
          `${threadListPath}?threadId=${newThreadId}&limit=1`,
        );
        expect((await filtered.json()).data).toEqual([
          expect.objectContaining({ id: newThreadId, title: "Инструкции" }),
        ]);
        const messagesPath = `${staffChatPath}/threads/${threadId}/messages`;
        const siblingMessagesPath = `${staffChatPath}/threads/${newThreadId}/messages`;
        const fileName = "Инструкция.txt";
        const fileContents = "Проверить поля макета.\n";
        const sourceSystemId = randomUUID();
        const sendFile = (text: string, key: string, expectSuccess = true) => {
          const form = new FormData();
          form.set("data", JSON.stringify({ sourceSystemId: key }));
          form.append(
            "files",
            new File([text], fileName, { type: "text/plain" }),
          );
          return request(owner.id, messagesPath, "POST", form, expectSuccess);
        };

        const sent = await sendFile(fileContents, sourceSystemId);
        const { data: message }: { data: IChatMessage } = await sent.json();
        expect(message).toMatchObject({
          description: "",
          authorProfileIds: [actorProfile.id],
          attachments: [],
          privateAttachments: [{ id: expect.any(String), name: fileName }],
        });
        expect(message.metadata).not.toHaveProperty("customerWorkAttachments");
        const [file] = message.privateAttachments ?? [];
        if (!file) {
          throw new Error("Expected a protected training attachment");
        }

        const replayed = await sendFile(fileContents, sourceSystemId);
        expect((await replayed.json()).data).toMatchObject({
          id: message.id,
          privateAttachments: [file],
        });
        const changed = await sendFile("Другой файл", sourceSystemId, false);
        expect(changed.status).toBe(409);

        const listed = await request(owner.id, messagesPath);
        const { data: messages }: { data: IChatMessage[] } =
          await listed.json();
        expect(messages.filter(({ id }) => id === message.id)).toEqual([
          expect.objectContaining({
            id: message.id,
            description: "",
            attachments: [],
            privateAttachments: [file],
          }),
        ]);
        // Exercise the normal multipart route for both typed and opaque media.
        // Playback is a browser concern. This fixture checks container headers
        // and byte-for-byte delivery to the authorized thread participant.
        const media = [
          new File(
            [
              Buffer.from(
                "524946462600000057415645666d74201000000001000100401f0000803e00000200100064617461020000000000",
                "hex",
              ),
            ],
            "Запись.wav",
            { type: "audio/wav" },
          ),
          new File(
            [
              Buffer.from(
                "000000186674797069736f6d0000000069736f6d6d703432",
                "hex",
              ),
            ],
            "Ролик.mp4",
            { type: "video/mp4" },
          ),
        ];
        const mediaForm = new FormData();
        mediaForm.set("data", JSON.stringify({ sourceSystemId: randomUUID() }));
        for (const clip of media) {
          mediaForm.append("files", clip);
        }
        const secondSend = await request(
          owner.id,
          messagesPath,
          "POST",
          mediaForm,
        );
        const { data: wrongMessage }: { data: IChatMessage } =
          await secondSend.json();
        const uploadedMedia = wrongMessage.privateAttachments ?? [];
        expect(uploadedMedia.map(({ name }) => name)).toEqual(
          media.map(({ name }) => name),
        );
        for (const [index, attachment] of uploadedMedia.entries()) {
          const path = customerWorkAttachmentPath(
            owner.id,
            threadId,
            wrongMessage.id,
            attachment.id,
          );
          const response = await request(owner.id, path);
          expect(new Uint8Array(await response.arrayBuffer())).toEqual(
            new Uint8Array(await media[index].arrayBuffer()),
          );
        }
        const unauthorizedMessages = await request(
          buyer.id,
          `${subjectRoute}/${buyer.id}/social-module/profiles/${buyerProfile.id}/chats/${chatId}/threads/${threadId}/messages`,
          "GET",
          undefined,
          false,
        );
        expect(unauthorizedMessages.status).toBe(404);

        const download = customerWorkAttachmentPath(
          owner.id,
          threadId,
          message.id,
          file.id,
        );
        const fileResponse = await request(owner.id, download);
        expect(fileResponse.headers.get("Content-Type")).toBe(
          "application/octet-stream",
        );
        expect(fileResponse.headers.get("Cache-Control")).toBe(
          "private, no-store",
        );
        expect(fileResponse.headers.get("Content-Disposition")).toContain(
          `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`,
        );
        expect(await fileResponse.text()).toBe(fileContents);
        const head = await request(owner.id, download, "HEAD");
        expect(head.headers.get("Content-Length")).toBe(
          String(Buffer.byteLength(fileContents)),
        );
        expect(await head.text()).toBe("");

        const emptySibling = await request(owner.id, siblingMessagesPath);
        expect((await emptySibling.json()).data).toEqual([]);
        const inaccessible = [
          { actorId: owner.id, threadId: newThreadId, messageId: message.id },
          {
            actorId: owner.id,
            threadId: shopperThread.id,
            messageId: message.id,
          },
          { actorId: owner.id, threadId, messageId: wrongMessage.id },
          { actorId: buyer.id, threadId, messageId: message.id },
        ];
        for (const access of inaccessible) {
          const { actorId } = access;
          const path = customerWorkAttachmentPath(
            actorId,
            access.threadId,
            access.messageId,
            file.id,
          );
          for (const method of ["GET", "HEAD"]) {
            const refused = await request(
              actorId,
              path,
              method,
              undefined,
              false,
            );
            expect(refused.status).toBe(404);
          }
        }
        const wrongSession = await request(
          buyer.id,
          download,
          "GET",
          undefined,
          false,
        );
        expect(wrongSession.ok).toBe(false);
        expect((await browser.request(download)).ok).toBe(false);

        const savedProfile = await request(
          owner.id,
          staffProfilePath,
          "PATCH",
          {
            title: { en: "Editor", ru: "Редактор обложек" },
            description: { ru: "Проверяет обложки перед публикацией." },
          },
        );
        expect(savedProfile.status).toBe(200);
        const employee =
          await subject.ecommerceModuleStoreFindByIdEmployeeFindById.execute(
            owner.id,
            employeeScope,
          );
        expect(employee.name).toBe("Редактор обложек");
        expect(employee.training).toEqual({
          ...initial.training,
          threads: [
            { id: threadId, title: "Редактор" },
            { id: newThreadId, title: threadInput.title },
          ],
        });
        await expect(
          social.profile.findById({ id: profileId }),
        ).resolves.toMatchObject({
          title: { en: "Editor", ru: "Редактор обложек" },
          description: { ru: "Проверяет обложки перед публикацией." },
        });

        const source = {
          title: "Материалы",
          content: "Каркас сделан из ясеня.",
        };
        const staffSourcesPath = `${staffProfilePath}/knowledge/sources`;
        const manual = new FormData();
        manual.set("data", JSON.stringify(source));
        manual.set(
          "files",
          new File([manualText], "photo-guide.txt", { type: "text/plain" }),
        );
        const createdSource = (
          await (
            await request(owner.id, staffSourcesPath, "POST", manual)
          ).json()
        ).data;
        expect(createdSource).toMatchObject({
          title: source.title,
          indexedContentHash: createdSource.contentHash,
        });
        expect(syntheses).toBe(1);
        expect(createdSource.content).toContain(source.content);
        expect(createdSource.content).toContain(manualText);
        expect(createdSource.content).toContain(manualSummary);
        const sourcePath = `${staffSourcesPath}/${createdSource.id}`;
        const editedSource = {
          title: source.title,
          content: "Каркас сделан из дуба.",
          expectedTitle: source.title,
          expectedContentHash: createdSource.contentHash,
        };
        const revised = (
          await (
            await request(owner.id, sourcePath, "PATCH", editedSource)
          ).json()
        ).data;
        expect(syntheses).toBe(2);
        expect(revised.content).toContain(editedSource.content);
        expect(revised.content).toContain(manualSummary);
        expect(revised.contentHash).not.toBe(createdSource.contentHash);
        expect(revised.indexedContentHash).toBe(revised.contentHash);
        const embeddings = () =>
          network.mock.calls.filter(([url]) =>
            String(url).endsWith("/embeddings"),
          ).length;
        const beforeReindex = embeddings();
        expect(
          (await request(owner.id, sourcePath + "/reindex", "POST")).status,
        ).toBe(200);
        expect(embeddings()).toBeGreaterThan(beforeReindex);
        const filesPath = sourcePath + "/files";
        const reanalyze = new FormData();
        reanalyze.set("reanalyze", "true");
        const beforeReanalysis = embeddings();
        expect(
          (await request(owner.id, filesPath, "POST", reanalyze)).status,
        ).toBe(200);
        expect(embeddings()).toBeGreaterThan(beforeReanalysis);
        expect(syntheses).toBe(3);
        const knowledge = await request(owner.id, staffSourcesPath);
        expect((await knowledge.json()).data).toContainEqual(
          expect.objectContaining({
            title: source.title,
            content: revised.content,
          }),
        );

        expectedEmbedding = undefined;
        const ownNotesPath = `${subjectRoute}/${owner.id}/social-module/profiles/${actorProfile.id}/knowledge/sources/personal`;
        const firstNote = {
          title: "Мой стиль",
          content: "Для макета я выбираю красный.",
          operationKey: randomUUID(),
        };
        const createdNote = (
          await (
            await request(owner.id, ownNotesPath, "POST", firstNote)
          ).json()
        ).data;
        expect(createdNote).toMatchObject({
          editable: true,
          indexedContentHash: createdNote.contentHash,
        });
        const edit = {
          title: firstNote.title,
          content: "Для макета я выбираю синий.",
          expectedContentHash: createdNote.contentHash,
          expectedTitle: createdNote.title,
        };
        const editedNote = (
          await (
            await request(
              owner.id,
              `${ownNotesPath}/${createdNote.id}`,
              "PATCH",
              edit,
            )
          ).json()
        ).data;
        expect(editedNote.contentHash).not.toBe(createdNote.contentHash);
        expect(editedNote.indexedContentHash).toBe(editedNote.contentHash);
        const personalList = (
          await (await request(owner.id, ownNotesPath)).json()
        ).data;
        expect(personalList).toContainEqual(
          expect.objectContaining({
            id: createdNote.id,
            editable: true,
            content: edit.content,
          }),
        );
        const staffTraining = new EmployeeTraining(subject);
        const scope = await staffTraining.knowledgeScope({
          ...employeeScope,
          profileId,
          chatId,
          threadId,
          actorProfileId: actorProfile.id,
        });
        expect(scope.personalKnowledgeSourceIds).toContain(createdNote.id);
        expectedEmbedding = employeeEmbedding;
        const references = await staffTraining.references(
          scope,
          "Какой цвет я выбираю для макета?",
        );
        const preference = references.find(
          (entry) => entry.id === createdNote.id,
        );
        expect(preference).toMatchObject({
          version: editedNote.contentHash,
          text: expect.stringContaining(edit.content),
        });
        expect(preference?.text).not.toContain(firstNote.content);
        const conn = await rbac.subjectsToIdentities.providerConnection(id);
        if (!conn) throw new Error("Missing staff provider connection");
        await subject.providerConnections.revoke(owner.id, {
          ...employeeScope,
          connectionId: conn.id,
          expectedVersion: conn.version,
        });
        const beforeRejection = embeddings();
        for (const [path, method, data] of [
          [
            staffSourcesPath,
            "POST",
            { title: "Packaging", content: "Keep the protective wrap." },
          ],
          [
            sourcePath,
            "PATCH",
            {
              ...editedSource,
              content: "Keep the protective wrap.",
              expectedContentHash: revised.contentHash,
            },
          ],
          [sourcePath + "/reindex", "POST", undefined],
          [filesPath, "POST", reanalyze],
        ] as const) {
          expect(
            (await request(owner.id, path, method, data, false)).status,
          ).toBe(403);
        }
        expect(embeddings()).toBe(beforeRejection);
        expect(syntheses).toBe(3);
        const attached = (await (await request(owner.id, filesPath)).json())
          .data;
        expect(attached).toHaveLength(1);
        expect(attached[0].file).toMatchObject({
          adminTitle: "photo-guide.txt",
        });
        expect(
          (await (await request(owner.id, staffSourcesPath)).json()).data,
        ).toEqual([
          expect.objectContaining({
            id: revised.id,
            content: revised.content,
          }),
        ]);

        const skill = {
          slug: "review",
          title: "Проверка",
          description: "Проверь поля.",
        };
        const createdSkill = await request(
          owner.id,
          `${staffProfilePath}/skills`,
          "POST",
          skill,
        );
        expect(createdSkill.status).toBe(200);
        const { id: skillId } = (await createdSkill.json()).data as {
          id: string;
        };
        const edited = { ...skill, description: "Сверь поля с брифом." };
        expect(
          (
            await request(
              owner.id,
              `${staffProfilePath}/skills/${skillId}`,
              "PATCH",
              edited,
            )
          ).status,
        ).toBe(200);
        const skills = await request(owner.id, `${staffProfilePath}/skills`);
        expect(skills.status).toBe(200);
        expect((await skills.json()).data).toContainEqual(
          expect.objectContaining(edited),
        );

        expect(
          (
            await request(
              buyer.id,
              staffProfilePath,
              "PATCH",
              { title: { ru: "Чужой" } },
              false,
            )
          ).ok,
        ).toBe(false);
        expect(
          (
            await request(
              buyer.id,
              `${shopperProfilePath}/skills`,
              "GET",
              undefined,
              false,
            )
          ).ok,
        ).toBe(false);
        expect(
          (
            await request(
              buyer.id,
              `${shopperProfilePath}/knowledge/sources`,
              "GET",
              undefined,
              false,
            )
          ).ok,
        ).toBe(false);
      } finally {
        network.mockRestore();
      }
      throw rollback;
    }),
  );
  try {
    await operation;
  } catch (error) {
    if (error !== rollback) {
      throw error;
    }
    return;
  }
  throw new Error("The employee training fixture was not rolled back");
});

it("indexes each employee's training note with its current personal key", async () => {
  await expect(
    getDrizzle({}).transaction((tx) =>
      withConsistencyDatabase(tx, async () => {
        const { rbac, ecommerce, social } = createService(
          createScenarioAssembly(),
        ).modules;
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
        const employee = async (name: string) => {
          const row =
            await subject.ecommerceModuleStoreFindByIdEmployeeCreate.execute(
              owner.id,
              {
                storeId: store.id,
                name,
                operationKey: randomUUID(),
              },
            );
          if (row.kind !== "create-employee")
            throw new Error("Missing employee");
          const chat = await social.chat.findById({ id: row.data.chatId });
          if (!chat) throw new Error("Missing private training chat");
          const scope = await subject.storeEmployees.scopeForChat(
            owner.id,
            chat,
            row.data.threadId,
          );
          return {
            id: row.data.id,
            remember: (text: string) =>
              new EmployeeTraining(subject).send({
                actorId: owner.id,
                actorProfileId: scope.actorProfileId,
                chat,
                threadId: row.data.threadId,
                text: "Remember: " + text,
                attachments: [],
              }),
          };
        };
        const first = await employee("Product editor");
        const second = await employee("Store photographer");
        const firstKey = "fixture-editor-key";
        const secondKey = "fixture-photographer-key";
        await connectAgentProvider(
          subject,
          owner.id,
          store.id,
          first.id,
          firstKey,
        );
        const connection = () =>
          rbac.subjectsToIdentities.providerConnection(first.id);
        const original = await connection();
        if (!original) throw new Error("Missing employee connection");
        const network = jest
          .spyOn(globalThis, "fetch")
          .mockImplementation(() => {
            throw new Error("Unexpected provider call");
          });
        const index = async (
          agent: typeof first,
          note: string,
          key: string,
        ) => {
          network.mockImplementationOnce(async (url, init) => {
            expect(JSON.parse(String(init?.body)).input.join(" ")).toContain(
              note,
            );
            return embeddingResponse(url, init, {
              model: employeeEmbedding.model,
              secret: key,
            });
          });
          const calls = network.mock.calls.length;
          const result = await agent.remember(note);
          expect(network.mock.calls).toHaveLength(calls + 1);
          expect(result.id).toBeTruthy();
        };
        try {
          await expect(second.remember("A key is required.")).rejects.toThrow(
            "provider API key for this agent",
          );
          expect(network).not.toHaveBeenCalled();
          const terms = {
            maxInputTokens: 32000,
            maxOutputTokens: 1,
            maxCostUsd: "1",
            inputUsdPerMillion: "0.13",
            outputUsdPerMillion: "0",
            settlementCurrency: "usd" as const,
            workMultiplier: "1",
            version: "fixture-embedding",
          };
          const binding = (model: string) => [
            { capability: "embedding" as const, model, terms },
          ];
          await connectAgentProvider(
            subject,
            owner.id,
            store.id,
            second.id,
            secondKey,
            binding("text-embedding-3-small"),
          );
          await expect(
            second.remember("A compatible index is required."),
          ).rejects.toThrow("selected model is unavailable");
          expect(network).not.toHaveBeenCalled();
          const secondConnection =
            await rbac.subjectsToIdentities.providerConnection(second.id);
          if (!secondConnection) throw new Error("Missing second connection");
          await subject.providerConnections.rotate(owner.id, {
            storeId: store.id,
            subjectId: second.id,
            connectionId: secondConnection.id,
            expectedVersion: secondConnection.version,
            secret: secondKey,
            models: binding(employeeEmbedding.model),
          });
          await index(first, "Use metric units.", firstKey);
          await index(second, "Use a neutral background.", secondKey);
          const target = {
            storeId: store.id,
            subjectId: first.id,
            connectionId: original.id,
          };
          const rotatedKey = "fixture-rotated-editor-key";
          await subject.providerConnections.rotate(owner.id, {
            ...target,
            expectedVersion: original.version,
            secret: rotatedKey,
          });
          await index(first, "Keep dimensions in millimetres.", rotatedKey);
          const rotated = await connection();
          if (!rotated) throw new Error("Missing rotated connection");
          await subject.providerConnections.revoke(owner.id, {
            ...target,
            expectedVersion: rotated.version,
          });
          const before = network.mock.calls.length;
          await expect(
            first.remember("Record packaging dimensions."),
          ).rejects.toThrow("provider API key for this agent");
          expect(network.mock.calls).toHaveLength(before);
          await index(second, "Retain the original photograph.", secondKey);
        } finally {
          network.mockRestore();
        }
        throw rollback;
      }),
    ),
  ).rejects.toBe(rollback);
});
