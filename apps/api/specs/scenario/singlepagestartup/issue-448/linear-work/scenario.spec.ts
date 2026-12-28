import { purgePrivateFileFixture } from "../../../../../../../tools/testing/purge-fixture";
import { walletSessions } from "../../../test-utils/wallet-session";
import { connectAgentProvider } from "../../../test-utils/agent-provider";
import { randomUUID } from "node:crypto";
import { v5 as uuidV5 } from "uuid";
import Decimal from "decimal.js";
import { and, eq, inArray, or, sql } from "drizzle-orm";
import { Table as TaskStage } from "@sps/crm/relations/tasks-to-stages/backend/repository/database";
import { Hono } from "hono";
import { signJwt } from "@sps/backend-utils";
import { Controller as SubjectController } from "@sps/rbac/models/subject/backend/app/api/src/lib/controller";
import type {
  IStoreAssignInput,
  IStoreAssignResult,
  IStoreTransitionInput,
  IStoreTransitionResult,
} from "@sps/rbac/models/subject/sdk/model";
import {
  DefaultApp,
  recipientSockets,
  withConsistencyDatabase,
} from "@sps/shared-backend-api";
import { createScenarioAssembly } from "../../../test-utils/assembly";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { Table as PaymentIntent } from "@sps/billing/models/payment-intent/backend/repository/database";
import { Table as Task } from "@sps/crm/models/task/backend/repository/database";
import { Table as Subject } from "@sps/rbac/models/subject/backend/repository/database";
import { Provider as KvProvider } from "@sps/providers-kv";
import { createService } from "@sps/rbac/models/execution/backend/app/api/src/lib/bootstrap";
import { createService as createAgent } from "@sps/agent/models/agent/backend/app/api/src/lib/bootstrap";
import { TelegramMessage } from "@sps/agent/models/agent/backend/app/api/src/lib/service/startup/telegram-message";
import { TelegramMessageDelivery } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/startup/telegram/message-delivery";
import { api as rbacModuleSubjectApi } from "@sps/rbac/models/subject/sdk/server";
import { readOrderCheckoutButtons } from "@sps/rbac/models/subject/sdk/model/src/lib/order-work";
import { bindTelegramCustomerWorkThread } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/customer-work/delivery";
import { Handler as MessageHandler } from "@sps/rbac/models/subject/backend/app/api/src/lib/controller/startup/social-module/profile/find-by-id/chat/find-by-id/message/create";
import { MessageNotification } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/startup/social-module/chat/message-notification";
import { Service as ChatMembership } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/startup/social-module/chat/membership";
import { Service as ChatGrants } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/startup/social-module/chat/grants";
import { KV_PROVIDER, RBAC_JWT_SECRET } from "@sps/shared-utils";
import { workAccounts } from "../../../test-utils/work-accounts";

jest.setTimeout(240_000);

const rollback = new Error("Rollback linear work fixture");
const nextStageInstruction =
  "Start the outline with three business objectives.";
const outlineOutput =
  "The objectives are access, retention, and reliable fulfilment.";
const outlineEvidence = "The outline states three concrete objectives.";
const reviewInstruction = "Check that the outline covers the agreed scope.";
const reviewOutput = "The outline covers the agreed scope.";
const questions = {
  clarify:
    "Customer background. ".repeat(140) +
    "Which materials are needed for the brief?",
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

it("lets the creator manage a personal chat while a second registered member cannot rename it", async () => {
  const { subject, api, session } = await walletSessions();
  const rollback = new Error("Discard conversation and membership");
  await expect(
    getDrizzle({}).transaction((tx) =>
      withConsistencyDatabase(tx, async () => {
        const { social } = subject.modules;
        const owner = await session(),
          reader = await session();
        const profileFor = async (subjectId: string) => {
          const profile = await social.profile.create({
            data: { variant: "default", slug: randomUUID() },
          });
          await subject.module.subjectsToSocialModuleProfiles.create({
            data: {
              subjectId,
              socialModuleProfileId: profile.id,
              variant: "default",
            },
          });
          return profile;
        };
        await profileFor(owner.id);
        const member = await profileFor(reader.id);
        async function send(
          actor: typeof owner,
          method: string,
          path: string,
          data: object,
        ) {
          const jwt = await signJwt(
            { subjectId: actor.id, type: "access", lifetimeInSeconds: 120 },
            RBAC_JWT_SECRET!,
          );
          const body = new FormData();
          body.set("data", JSON.stringify(data));
          return api.request(actor.path + "/social-module/chats" + path, {
            method,
            headers: { Authorization: `Bearer ${jwt}` },
            body,
          });
        }
        const created = await send(owner, "POST", "", {
          title: "Planning",
        });
        if (!created.ok)
          throw new Error(
            `Chat creation returned ${created.status} ${await created.text()}`,
          );
        const {
          data: { socialModuleChat: chat },
        } = (await created.json()) as {
          data: { socialModuleChat: { id: string } };
        };
        const path = "/" + chat.id;
        const invited = await send(owner, "POST", path + "/profiles", {
          socialModuleProfileId: member.id,
          history: "all",
        });
        if (!invited.ok)
          throw new Error(
            `Chat invitation returned ${invited.status} ${await invited.text()}`,
          );
        expect([403, 404]).toContain(
          (await send(reader, "PATCH", path, { title: "Guest edit" })).status,
        );
        expect((await social.chat.findById({ id: chat.id }))?.title).toBe(
          "Planning",
        );
        const changed = await send(owner, "PATCH", path, {
          title: "Revised",
        });
        expect(changed.status).toBe(200);
        expect(
          JSON.parse((await social.chat.findById({ id: chat.id }))!.title!),
        ).toEqual({ ru: "Revised" });
        expect([400, 403, 422]).toContain(
          (
            await send(reader, "POST", "", {
              variant: "customer-work",
              sourceSystemId: randomUUID(),
            })
          ).status,
        );
        throw rollback;
      }),
    ),
  ).rejects.toBe(rollback);
}, 60000);

it("replays only the reader's still-unread messages when an offline participant reconnects without email", async () => {
  const subject = createService(createScenarioAssembly()).modules.rbac.subject;
  const { social, notification: notifications } = subject.modules;
  const delivery = subject.messageDelivery;
  social.message.configureDelivery({
    created: (messageId) => delivery.publish(messageId),
    linked: (messageId) => delivery.linked(messageId),
  });
  const socket = jest.spyOn(recipientSockets, "send").mockResolvedValue(false);
  const handle = jest.spyOn(subject, "handleChatInput");
  const paidWork = jest.spyOn(subject, "executeAssignedMessage");
  const mail = jest
    .spyOn(notifications.notification, "send")
    .mockResolvedValue(null);
  let savedNoticeId = "";
  const cleanup = new Error("Rollback offline chat fixtures");
  try {
    await expect(
      getDrizzle({}).transaction((tx) =>
        withConsistencyDatabase(tx, async () => {
          const author = await subject.create({ data: {} });
          // All fixtures share a PostgreSQL transaction, including its default
          // timestamps. The recipient already had an account before these posts.
          const reader = await subject.create({ data: {} });
          await tx
            .update(Subject)
            .set({ socialThreadReadsSince: new Date(0) })
            .where(eq(Subject.id, reader.id));
          const visitor = await subject.create({ data: {} });
          const personalAgent = await subject.create({
            data: { variant: "agent" },
          });
          const profileFor = async (subjectId: string, variant = "default") => {
            const profile = await social.profile.create({
              data: { slug: randomUUID(), variant },
            });
            await subject.module.subjectsToSocialModuleProfiles.create({
              data: { subjectId, socialModuleProfileId: profile.id },
            });
            return profile;
          };
          const sender = await profileFor(author.id);
          const participant = await profileFor(reader.id);
          const automated = await profileFor(
            personalAgent.id,
            "artificial-intelligence",
          );
          const { socialModuleChat: chat, socialModuleDefaultThread: thread } =
            await subject.socialModuleChatLifecycleCreateChatWithDefaultThread({
              subjectId: author.id,
              data: { slug: randomUUID(), variant: "default" },
              requestedSocialModuleProfileId: sender.id,
              autoBootstrapProfile: false,
            });
          const membership = new ChatMembership(subject);
          await membership.invite({
            subjectId: author.id,
            chatId: chat.id,
            profileId: participant.id,
            history: "all",
          });
          await expect(
            membership.invite({
              subjectId: author.id,
              chatId: chat.id,
              profileId: automated.id,
              history: "all",
            }),
          ).rejects.toThrow("Permission error");
          const agentMembership = await membership.invite({
            subjectId: author.id,
            chatId: chat.id,
            agentSubjectId: personalAgent.id,
            history: "all",
          });
          expect(agentMembership.profileId).not.toEqual(automated.id);
          const managers = await subject.chatAgentManagement.execute({
            subjectId: author.id,
            chatId: chat.id,
          });
          expect(managers.map((profile) => profile.id)).toEqual([
            agentMembership.profileId,
          ]);
          const grants = new ChatGrants(subject);
          const post = async () => {
            const message = await social.message.create({
              data: { description: "Offline fixture" },
            });
            await social.chatsToMessages.create({
              data: { chatId: chat.id, messageId: message.id },
            });
            await social.threadsToMessages.append({
              data: { threadId: thread.id, messageId: message.id },
            });
            await social.profilesToMessages.create({
              data: { profileId: sender.id, messageId: message.id },
            });
            await grants.newMessage(chat.id, message.id);
            expect(
              await delivery.canNotifyHuman({
                subjectId: reader.id,
                profileId: participant.id,
                messageId: message.id,
                chatId: chat.id,
                threadId: thread.id,
              }),
            ).toBe(true);
            await delivery["consume"](message.id);
            expect(
              handle.mock.calls
                .filter(([, input]) => input.id === message.id)
                .map(([id]) => id)
                .sort(),
            ).toEqual([author.id, reader.id, personalAgent.id].sort());
            const noticeId = uuidV5(`chat-message:${reader.id}`, message.id);
            expect(
              await notifications.notification.findById({ id: noticeId }),
            ).toMatchObject({
              reciever: reader.id,
              variant: "in-app",
              status: "new",
              sourceSystemId: message.id,
              data: {
                chatId: chat.id,
                threadId: thread.id,
                profileId: participant.id,
              },
            });
            const authorNoticeId = uuidV5(
              `chat-message:${author.id}`,
              message.id,
            );
            expect(
              await notifications.notification.findById({ id: authorNoticeId }),
            ).toBeFalsy();
            return { messageId: message.id, noticeId };
          };
          const first = await post();
          const seen = await post();
          savedNoticeId = first.noticeId;
          await social.profilesToMessages.markRead({
            profileId: participant.id,
            messageId: seen.messageId,
          });
          const replay = new MessageNotification(subject);
          socket.mockClear().mockResolvedValue(true);
          await replay.resume(visitor.id);
          expect(socket).not.toHaveBeenCalled();
          await replay.resume(reader.id);
          await replay.resume(reader.id);
          expect(socket).toHaveBeenCalledTimes(1);
          expect(socket).toHaveBeenCalledWith(reader.id, {
            slug: "chat-message",
            subjectId: reader.id,
            messageId: first.messageId,
            chatId: chat.id,
            threadId: thread.id,
          });
          expect(
            (await notifications.notification.findById({ id: first.noticeId }))
              ?.status,
          ).toBe("sent");
          expect(
            (await notifications.notification.findById({ id: seen.noticeId }))
              ?.status,
          ).toBe("cancelled");
          socket.mockResolvedValue(false);
          const lost = await post();
          await membership.remove(author.id, chat.id, participant.id);
          socket.mockClear().mockResolvedValue(true);
          await replay.resume(reader.id);
          expect(socket).not.toHaveBeenCalled();
          expect(
            (await notifications.notification.findById({ id: lost.noticeId }))
              ?.status,
          ).toBe("cancelled");
          expect(mail).not.toHaveBeenCalled();
          expect(paidWork).not.toHaveBeenCalled();
          throw cleanup;
        }),
      ),
    ).rejects.toBe(cleanup);
    expect(
      await notifications.notification.findById({ id: savedNoticeId }),
    ).toBeFalsy();
  } finally {
    socket.mockRestore();
    mail.mockRestore();
    paidWork.mockRestore();
    handle.mockRestore();
  }
});

it("applies the Telegram subscription guard to a Social post without an HTTP Action and handles retries once", async () => {
  const agent = createAgent(createScenarioAssembly());
  const { social, rbac } = agent.modules;
  const { messageDelivery } = rbac.subject;
  const adapter = new TelegramMessage(agent);
  const process = jest.fn((subjectId: string, messageId: string) =>
    adapter.handle(subjectId, messageId),
  );
  messageDelivery.configureTelegramMessage(process);
  social.message.configureDelivery({
    created: (id) => messageDelivery.publish(id),
    linked: (id) => messageDelivery.linked(id),
  });
  const channel = {
    name: "Test channel",
    link: "https://example.invalid/channel",
  };
  const configuration = jest
    .spyOn(
      agent as unknown as {
        getTelegramRequiredSubscriptionChannelConfiguration: (typeof agent)["getTelegramRequiredSubscriptionChannelConfiguration"];
      },
      "getTelegramRequiredSubscriptionChannelConfiguration",
    )
    .mockReturnValue({
      isConfigured: true,
      isPartiallyConfigured: false,
      id: "-1",
      ...channel,
    });
  const native = jest
    .spyOn(TelegramMessageDelivery.prototype, "deliver")
    .mockResolvedValue();
  const paidWork = jest.spyOn(rbac.subject, "executeAssignedMessage");
  const createReply = jest
    .spyOn(
      rbacModuleSubjectApi,
      "socialModuleProfileFindByIdChatFindByIdThreadFindByIdMessageCreate",
    )
    .mockResolvedValue(
      {} as Awaited<
        ReturnType<
          typeof rbacModuleSubjectApi.socialModuleProfileFindByIdChatFindByIdThreadFindByIdMessageCreate
        >
      >,
    );
  const http = jest
    .spyOn(globalThis, "fetch")
    .mockRejectedValue(
      new Error("Unexpected external request in rollback fixture"),
    );
  const cleanup = new Error("Rollback Telegram subscription fixtures");
  let firstMessage = "";
  try {
    await expect(
      getDrizzle({}).transaction((tx) =>
        withConsistencyDatabase(tx, async () => {
          const sender = await rbac.subject.create({ data: {} });
          const bot = await rbac.subject.create({ data: { variant: "agent" } });
          const senderProfile = await social.profile.create({
            data: { slug: randomUUID() },
          });
          const botProfile = await social.profile.create({
            data: { slug: randomUUID(), variant: "artificial-intelligence" },
          });
          const chat = await social.chat.create({
            data: {
              slug: randomUUID(),
              variant: "telegram",
              sourceSystemId: "-1234",
            },
          });
          const thread = await social.thread.create({
            data: { slug: randomUUID() },
          });
          await social.chatsToThreads.create({
            data: { chatId: chat.id, threadId: thread.id },
          });
          for (const [member, profile, variant] of [
            [sender, senderProfile, "default"],
            [bot, botProfile, "telegram-personal-ai-agent"],
          ] as const) {
            await rbac.subjectsToSocialModuleProfiles.create({
              data: {
                subjectId: member.id,
                socialModuleProfileId: profile.id,
                variant,
              },
            });
            await social.profilesToChats.create({
              data: { chatId: chat.id, profileId: profile.id, variant },
            });
          }
          const slug = "required-telegram-channel-subscriber";
          const [existingRole] = await rbac.role.find({
            params: {
              filters: { and: [{ column: "slug", method: "eq", value: slug }] },
            },
          });
          const subscription =
            existingRole ?? (await rbac.role.create({ data: { slug } }));
          const post = async () => {
            const message = await social.message.create({
              data: {
                description: "Synthetic question for the Telegram participant",
              },
            });
            await social.chatsToMessages.create({
              data: { messageId: message.id, chatId: chat.id },
            });
            await social.threadsToMessages.append({
              data: { messageId: message.id, threadId: thread.id },
            });
            await social.profilesToMessages.create({
              data: { messageId: message.id, profileId: senderProfile.id },
            });
            await messageDelivery["consume"](message.id);
            return message.id;
          };
          firstMessage = await post();
          expect(process.mock.calls).toEqual([[bot.id, firstMessage]]);
          await adapter.handle(bot.id, firstMessage);
          await adapter.handle(sender.id, firstMessage);
          const replies = createReply.mock.calls.map(([request]) => ({
            subject: request.id,
            author: request.socialModuleProfileId,
            chat: request.socialModuleChatId,
            thread: request.socialModuleThreadId,
            channelLink: request.data.description?.split("\n\n").at(-1),
            interaction: request.data.interaction,
            source: request.data.sourceSystemId,
          }));
          expect(replies).toEqual([
            {
              subject: bot.id,
              author: botProfile.id,
              chat: chat.id,
              thread: thread.id,
              channelLink: `[${channel.name}](${channel.link})`,
              interaction: {
                inline_keyboard: [[{ text: channel.name, url: channel.link }]],
              },
              source: expect.stringMatching(/^telegram-reply:/),
            },
          ]);
          await rbac.subjectsToRoles.create({
            data: { subjectId: sender.id, roleId: subscription.id },
          });
          const subscribedMessage = await post();
          expect(process.mock.calls).toEqual([
            [bot.id, firstMessage],
            [bot.id, subscribedMessage],
          ]);
          expect(createReply).toHaveBeenCalledTimes(1);
          expect(paidWork).not.toHaveBeenCalled();
          expect(http).not.toHaveBeenCalled();
          throw cleanup;
        }),
      ),
    ).rejects.toBe(cleanup);
    expect(await social.message.findById({ id: firstMessage })).toBeFalsy();
  } finally {
    http.mockRestore();
    createReply.mockRestore();
    native.mockRestore();
    paidWork.mockRestore();
    configuration.mockRestore();
  }
});

it.each([
  "manual assignment",
  "overlapping inputs",
  "accepted decision",
  "accepted text",
  "stage outcomes",
  "due reminder",
  "due deadline",
  "late response",
] as const)("processes a linear order discussion with %s", async (scenario) => {
  const notify = jest
    .spyOn(MessageNotification.prototype, "deliver")
    .mockResolvedValue();
  const credential = "offline-linear-work";
  let checkConcurrentAck: (() => Promise<void>) | undefined;
  let moveDuringTextReply: (() => Promise<void>) | undefined;
  const handbackQuestion = "Which audience should the outline target?";
  let providerFailure: unknown;
  let expectHandbackHistory = false;
  let takeOverDuringGeneration: (() => Promise<void>) | undefined;
  const provider = jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (url, options) => {
      try {
        expect(String(url)).toBe("https://api.openai.com/v1/chat/completions");
        expect(
          new Headers(options?.headers).get("authorization") ===
            `Bearer ${credential}`,
        ).toBe(true);
        if (takeOverDuringGeneration) {
          const takeOver = takeOverDuringGeneration;
          takeOverDuringGeneration = undefined;
          await takeOver();
        }
        const request = JSON.parse(String(options?.body));
        const context = JSON.stringify(request.messages);
        const [decisionPrompt, offeredResults] = (
          request.messages[0]?.content ?? ""
        ).split("\nReturn only the JSON result for the applicable choice: ");
        const decision = offeredResults !== undefined;
        expect(request.model).toBe(decision ? "gpt-6.2-sol" : "gpt-6.2-astra");
        if (!decision && moveDuringTextReply) {
          const move = moveDuringTextReply;
          moveDuringTextReply = undefined;
          await move();
        }
        let output: string;
        if (decision) {
          const [decisionContext] = decisionPrompt.split("\n", 1);
          const state: {
            currentStage: { onEntryOrWork: string };
            verifiedState: { paid: boolean; trigger: { kind: string } };
          } = JSON.parse(decisionContext);
          const routes = new Set<string>(
            (JSON.parse(offeredResults) as { result: string }[]).map(
              ({ result }) => JSON.parse(result).route,
            ),
          );
          const transcript: { messageId: string; text?: string }[] =
            request.messages
              .filter((message: { role: string }) => message.role === "user")
              .map((message: { content: string }) =>
                JSON.parse(message.content),
              );
          const triggering = transcript.at(-1);
          if (triggering?.text === questions.confirm) {
            expect(
              transcript.some(({ text }) => text === questions.clarify),
            ).toBe(true);
          }
          const handback = state.verifiedState.trigger.kind === "handback";
          if (handback && expectHandbackHistory) {
            expect(transcript.map((t) => t.text)).toEqual(
              expect.arrayContaining([
                "Is the manager here?",
                "I am here and will check your brief.",
                questions.refuse,
              ]),
            );
            expect(context).toContain(outlineEvidence);
          }
          let route = routes.has("stay_reply") ? "stay_reply" : "stay";
          const currentInstruction = state.currentStage.onEntryOrWork;
          if (!handback && triggering?.text?.endsWith(questions.refuse)) {
            route = "cancel";
          } else if (currentInstruction === reviewInstruction) {
            if (state.verifiedState.paid) {
              route = "complete";
            }
          } else if (currentInstruction === nextStageInstruction) {
            if (
              !handback &&
              triggering?.text === "Please review the outline." &&
              transcript.some(({ text }) => text === outlineOutput)
            ) {
              route = "advance_reply";
            }
          } else if (!handback && triggering?.text === questions.confirm) {
            route = "advance_reply";
          }
          expect(routes).toContain(route);
          output = JSON.stringify({ route });
        } else if (
          context.includes("The human manager has returned control") &&
          expectHandbackHistory
        ) {
          expect(context).toContain(nextStageInstruction);
          expect(context).toContain("I am here and will check your brief.");
          output = handbackQuestion;
        } else if (context.includes(reviewInstruction)) {
          expect(request.messages).toEqual(
            expect.arrayContaining([
              expect.objectContaining({
                role: "user",
                content: questions.confirm,
              }),
              expect.objectContaining({
                role: "assistant",
                content: outlineOutput,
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
      } catch (error) {
        providerFailure = error;
        throw error;
      }
    });
  try {
    await getDrizzle({})
      .transaction((tx) =>
        withConsistencyDatabase(tx, async () => {
          const worker = createService(createScenarioAssembly());
          const { crm, billing, ecommerce, rbac, social } = worker.modules;
          const subject = rbac.subject;
          const delivery = subject.messageDelivery;
          social.message.configureDelivery({
            created: (messageId) => delivery.publish(messageId),
            linked: (messageId) => delivery.linked(messageId),
          });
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
            const result =
              await subject.ecommerceModuleStoreFindByIdEmployeeCreate.execute(
                owner.id,
                {
                  storeId: store.id,
                  name,
                  operationKey: randomUUID(),
                },
              );
            if (result.kind !== "create-employee")
              throw new Error("Expected a store employee");
            await connectAgentProvider(
              subject,
              owner.id,
              store.id,
              result.data.id,
              credential,
            );
            await open(result.data.id);
            return result.data;
          };
          const { id: workEmployee, profileId: employeeProfile } =
            await createEmployee("Brief specialist");
          const readsFor = (messageId: string, profileId = employeeProfile) =>
            social.profilesToMessages.find({
              params: {
                filters: {
                  and: [
                    { column: "messageId", method: "eq", value: messageId },
                    { column: "profileId", method: "eq", value: profileId },
                    { column: "variant", method: "eq", value: "read" },
                  ],
                },
              },
            });
          const expectSocialInput = async (...ids: string[]) => {
            expect(
              await tx
                .select({ id: TaskStage.id })
                .from(TaskStage)
                .where(
                  or(
                    inArray(TaskStage.id, ids),
                    inArray(
                      sql<string>`${TaskStage.detail}->>'messageId'`,
                      ids,
                    ),
                  ),
                ),
            ).toEqual([]);
          };
          const [removed] = await tx.execute<{ relation: string | null }>(
            sql`SELECT to_regclass('sps_sl_message_task_stage')::text AS relation`,
          );
          expect(removed.relation).toBeNull();
          const handle = async (messageId: string) => {
            const result = await subject.handleChatInput(workEmployee, {
              kind: "message",
              id: messageId,
            });
            if (providerFailure) {
              throw providerFailure;
            }
            if (!result) throw new Error("Expected an assigned message");
            return result;
          };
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
                  workPaymentMode: "fixed-result",
                },
                prices: [{ currencyId: usd.id, amount: "3" }],
              },
            },
          );
          const stageEmployee = {
            defaultAssigneeSubjectId: workEmployee,
            provider: { modelId: "gpt-6.2-astra" },
            decisionModelId: "gpt-6.2-sol",
          };
          const saved = await ecommerce.storesToCrmModuleFunnels.save({
            storeId: store.id,
            name: "Written business brief",
            kind: "individual-service",
            bindings: {},
            definition: {
              initialStageId: "scope",
              stages: [
                {
                  id: "scope",
                  name: "Confirm scope",
                  ...stageEmployee,
                  instruction:
                    "Agree on the scope of the written business brief.",
                  evidenceInstruction:
                    "The customer explicitly confirms the scope.",
                  waiting: {
                    expectedEvent: "message",
                    deadlineSeconds: 120,
                    reminderSeconds:
                      scenario === "due deadline" ||
                      scenario === "late response"
                        ? []
                        : [30, 60],
                  },
                  actions: [],
                },
                {
                  id: "outline",
                  name: "Outline",
                  ...stageEmployee,
                  instruction: nextStageInstruction,
                  evidenceInstruction: outlineEvidence,
                  actions: [],
                },
                {
                  id: "review",
                  name: "Review",
                  ...stageEmployee,
                  instruction: reviewInstruction,
                  invoiceAfterResult: true,
                  actions: [],
                },
              ],
            },
          });
          await ecommerce.storesToProductsToCrmModuleFunnels.assign({
            storeId: store.id,
            productId: product.id,
            funnelId: saved.id,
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
              await expectSocialInput(payload.data.id);
              const messageHistory = await tx
                .select({ id: TaskStage.id })
                .from(TaskStage)
                .where(
                  and(
                    eq(TaskStage.taskId, view.taskId),
                    inArray(TaskStage.kind, [
                      "customer-message",
                      "staff-message",
                    ]),
                  ),
                );
              expect(messageHistory).toEqual([]);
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
                await crm.tasksToStages.findByIdEvent({ id: request.eventId }),
              ).toMatchObject({ kind: "stage-entry" });
              return request;
            };
            return {
              buyer,
              buyerProfileId: profile.socialModuleProfileId,
              scope,
              post,
              pending,
              nextEntry,
              chatId: view.chatId,
              threadId: view.threadId,
            };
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
          if (scenario === "manual assignment") {
            const chat = await openDiscussion();
            const { scope } = chat;
            const channel = {
              ...scope,
              threadId: chat.threadId,
              chatId: chat.chatId,
            };
            const stale = await chat.nextEntry();
            const original = await crm.task.get(scope);
            const second = await subject.create({ data: {} });
            for (const actor of [second.id, chat.buyer.id]) {
              await rbac.subjectsToEcommerceModuleStores.create({
                data: {
                  subjectId: actor,
                  ecommerceModuleStoreId: store.id,
                  variant: "crm-manager",
                },
              });
            }
            const staff = new DefaultApp(
              {} as never,
              new SubjectController(subject),
              {} as never,
            );
            staff.useRoutes();
            const staffRoute = new Hono().route("/subjects", staff.hono);
            for (const id of [owner.id, second.id, chat.buyer.id]) {
              const identity = await rbac.identity.create({
                data: {
                  provider: "email_and_password",
                  email: `${id}@example.invalid`,
                },
              });
              await rbac.subjectsToIdentities.create({
                data: { subjectId: id, identityId: identity.id },
              });
            }
            const act = async <K extends "assign" | "transition">(
              actor: string,
              action: K,
              input: Omit<
                K extends "assign" ? IStoreAssignInput : IStoreTransitionInput,
                "storeId" | "taskId"
              >,
              pathActor = actor,
            ) => {
              const token = await signJwt(
                { subjectId: actor, type: "access", lifetimeInSeconds: 600 },
                RBAC_JWT_SECRET!,
              );
              const taskPath = `/subjects/${pathActor}/ecommerce-module/stores/${scope.storeId}/crm-module/tasks/${scope.taskId}`;
              const response = await staffRoute.request(
                action === "assign"
                  ? `${taskPath}/assignee`
                  : `${taskPath}/transitions`,
                {
                  method: action === "assign" ? "PATCH" : "POST",
                  headers: {
                    Authorization: `Bearer ${token}`,
                    "Content-Type": "application/json",
                  },
                  body: JSON.stringify({ data: input }),
                },
              );
              if (!response.ok)
                throw new Error(`${response.status} ${await response.text()}`);
              return (await response.json()).data as K extends "assign"
                ? IStoreAssignResult
                : IStoreTransitionResult;
            };
            await expect(
              act(
                chat.buyer.id,
                "assign",
                {
                  assigneeId: owner.id,
                  expectedRevision: original.revision,
                  operationKey: randomUUID(),
                },
                owner.id,
              ),
            ).rejects.toThrow("401");
            const assign = async (
              actor: string,
              assigneeId: string,
              revision?: number,
            ) =>
              act(actor, "assign", {
                assigneeId,
                expectedRevision:
                  revision ?? (await crm.task.get(scope)).revision,
                operationKey: randomUUID(),
              });
            const move = async (actor: string, actionId: string) => {
              const current = await crm.task.get(scope);
              return act(actor, "transition", {
                actionId,
                reason: "Manager verified this stage with the buyer",
                evidence: "Approved scope",
                expectedRevision: current.revision,
                expectedAssignmentRevision: current.assignmentRevision,
                operationKey: randomUUID(),
              });
            };
            await expect(
              assign(chat.buyer.id, chat.buyer.id),
            ).rejects.toThrow();
            await expect(assign(owner.id, second.id)).rejects.toThrow();
            await expect(move(owner.id, "advance")).rejects.toThrow();
            takeOverDuringGeneration = async () => {
              await expect(assign(owner.id, owner.id)).resolves.toMatchObject({
                data: { assigneeId: owner.id, assignedAgentId: workEmployee },
              });
            };
            const before = await billing.walletsToCurrencies.total(
              storeWallet,
              usd.id,
            );
            const greeting = await worker.dispatch(stale);
            if (providerFailure) throw providerFailure;
            expect(greeting.state).toBe("delivered");
            await verifyOutput(
              greeting.id,
              "We can agree on the scope of the written business brief.",
            );
            expect(await crm.task.get(scope)).toMatchObject({
              assigneeId: owner.id,
              timer: null,
            });
            expect(
              new Decimal(
                await billing.walletsToCurrencies.total(storeWallet, usd.id),
              ).lt(before),
            ).toBe(true);
            await expect(
              assign(second.id, second.id, original.revision),
            ).rejects.toThrow();
            await expect(assign(second.id, workEmployee)).rejects.toThrow();
            await expect(
              subject.customerWork.deliverReply({
                ...stale,
                text: "Stale automatic reply",
              }),
            ).rejects.toThrow();
            await expect(
              subject.customerWork.completeStageCheck(stale, randomUUID(), {
                stageId: original.stageId,
                publicationId: original.publicationId,
                outcome: "advance_reply",
              }),
            ).resolves.toBe("stale");
            const input = await chat.post("Is the manager here?");
            const state = await delivery.scope(input);
            const activeProfile = state?.profiles.get(owner.id)?.[0];
            expect(activeProfile).toBeDefined();
            expect(
              await delivery.canNotifyHuman({
                subjectId: owner.id,
                messageId: input,
                profileId: activeProfile!,
                chatId: chat.chatId,
                threadId: chat.threadId,
              }),
            ).toBe(true);
            await delivery["consume"](input);
            expect(
              notify.mock.calls
                .filter(([notice]) => notice.messageId === input)
                .map(([notice]) => notice.subjectId),
            ).toEqual([owner.id]);
            await delivery["consume"](input);
            expect(
              notify.mock.calls.filter(
                ([notice]) => notice.messageId === input,
              ),
            ).toHaveLength(1);
            expect(
              (
                await subject.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindById.execute(
                  owner.id,
                  channel,
                )
              ).messages.map(({ id }) => id),
            ).toContain(input);
            expect(
              await subject.customerWork.pendingForMessage({
                messageId: input,
                threadId: chat.threadId,
              }),
            ).toBeNull();
            const reply = {
              text: "I am here and will check your brief.",
              operationKey: randomUUID(),
            };
            await expect(
              subject.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageCreate.execute(
                second.id,
                channel,
                reply,
              ),
            ).rejects.toThrow();
            const staffReply =
              await subject.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageCreate.execute(
                owner.id,
                channel,
                reply,
              );
            expect(staffReply).toMatchObject({ description: reply.text });
            await expectSocialInput(staffReply.id);
            await delivery["consume"](staffReply.id);
            expect(
              notify.mock.calls
                .filter(([notice]) => notice.messageId === staffReply.id)
                .map(([notice]) => notice.subjectId),
            ).toEqual([chat.buyer.id]);
            await expect(move(owner.id, "skip-to-review")).rejects.toThrow();
            await expect(move(owner.id, "advance")).resolves.toMatchObject({
              data: { stageId: "outline", assigneeId: owner.id },
            });
            const manualKey = randomUUID();
            const canceledByBuyer = await chat.post(
              questions.refuse,
              manualKey,
            );
            expect(await readsFor(canceledByBuyer)).toHaveLength(0);
            const returned = await assign(owner.id, workEmployee);
            expect(returned).toMatchObject({
              data: {
                stageId: "outline",
                assigneeId: workEmployee,
                assignedAgentId: workEmployee,
              },
            });
            await expect(
              subject.customerWork.deliverReply({
                ...stale,
                text: "Old reply after handback",
              }),
            ).rejects.toThrow();
            const handbackWork = await subject.customerWork.listPendingWork({
              taskId: scope.taskId,
            });
            expect(handbackWork).toHaveLength(1);
            const [assessment] = handbackWork;
            const event = await crm.tasksToStages.findByIdEvent({
              id: assessment.eventId,
            });
            expect(event).toMatchObject({
              kind: "customer-work-resumed",
              causeId: null,
              operationKey: `resume-work:${(await crm.task.get(scope)).assignmentRevision}`,
            });
            expect(event?.detail?.messageId).toBeUndefined();
            const beforeAssessment = provider.mock.calls.length;
            expectHandbackHistory = true;
            const assessed = await worker.dispatch(assessment);
            expectHandbackHistory = false;
            if (providerFailure) throw providerFailure;
            expect(assessed.state).toBe("delivered");
            await verifyOutput(assessed.id, handbackQuestion);
            const assessmentRuns = (await worker.findForTask(scope)).filter(
              (row) => row.eventId === assessment.eventId,
            );
            expect(assessmentRuns.map((row) => row.stepKey).sort()).toEqual(
              ["reply", "stage-check"].sort(),
            );
            expect(
              assessmentRuns.find((row) => row.stepKey === "stage-check")
                ?.result,
            ).toMatchObject({ text: '{"route":"stay_reply"}' });
            expect(provider.mock.calls.length).toBe(beforeAssessment + 2);
            const afterAssessment = await billing.walletsToCurrencies.total(
              storeWallet,
              usd.id,
            );
            await expect(worker.dispatch(assessment)).resolves.toEqual(
              assessed,
            );
            expect(provider.mock.calls.length).toBe(beforeAssessment + 2);
            expect(
              await billing.walletsToCurrencies.total(storeWallet, usd.id),
            ).toBe(afterAssessment);
            await expect(
              subject.customerWork.listPendingWork(scope),
            ).resolves.toEqual([]);
            await expect(
              subject.customerWork.pendingForMessage({
                messageId: canceledByBuyer,
                threadId: chat.threadId,
              }),
            ).resolves.toBeNull();
            expect((await crm.task.get(scope)).status).not.toBe("closed");
            expect(await chat.post(questions.refuse, manualKey)).toBe(
              canceledByBuyer,
            );
            expect(await readsFor(canceledByBuyer)).toHaveLength(0);
            const manualCalls = provider.mock.calls.length;
            await delivery["consume"](canceledByBuyer);
            expect(provider).toHaveBeenCalledTimes(manualCalls);
            expect(
              notify.mock.calls.filter(
                ([notice]) => notice.messageId === canceledByBuyer,
              ),
            ).toHaveLength(0);
            const fresh = await chat.post(questions.refuse);
            await expect(readsFor(fresh)).resolves.toHaveLength(0);
            const canceled = await handle(fresh);
            await expect(readsFor(fresh)).resolves.toHaveLength(1);
            await subject.processCustomerMessage(fresh);
            await expect(readsFor(fresh)).resolves.toHaveLength(1);
            expect(await worker.findExecution(canceled.id)).toMatchObject({
              eventId: fresh,
              result: { text: '{"route":"cancel"}' },
            });
            expect(await crm.task.get(scope)).toMatchObject({
              status: "closed",
              outcome: "closed-without-result",
            });
          }
          if (scenario === "overlapping inputs") {
            const chat = await openDiscussion();
            const { scope } = chat;
            await worker.dispatch(await chat.nextEntry());
            const background = await chat.post(questions.clarify);
            await handle(background);
            await expect(readsFor(background)).resolves.toHaveLength(1);
            const retryKey = randomUUID();
            const beforeFailure = (await crm.task.get(scope)).revision;
            const append = jest
              .spyOn(social.threadsToMessages, "append")
              .mockImplementationOnce(() => {
                throw new Error("Injected thread placement failure");
              });
            try {
              await expect(
                chat.post(questions.confirm, retryKey),
              ).rejects.toThrow();
            } finally {
              append.mockRestore();
            }
            expect((await crm.task.get(scope)).revision).toBe(beforeFailure);
            expect(
              await social.message.find({
                params: {
                  filters: {
                    and: [
                      {
                        column: "sourceSystemId",
                        method: "eq",
                        value: retryKey,
                      },
                    ],
                  },
                },
              }),
            ).toEqual([]);
            const postKey = retryKey;
            const first = await chat.post(questions.confirm, postKey);
            expect(await chat.post(questions.confirm, postKey)).toBe(first);
            const firstRequest = await chat.pending(first);
            const second = await chat.post("Please use distinct headings.");
            const secondRequest = await chat.pending(second);
            await expect(readsFor(first)).resolves.toHaveLength(0);
            await expect(readsFor(second)).resolves.toHaveLength(0);
            expect(firstRequest.eventId).toBe(first);
            expect(secondRequest.eventId).toBe(second);
            await expectSocialInput(first, second);
            takeOverDuringGeneration = async () => {
              // The second dispatch overlaps the first provider call.
              const calls = provider.mock.calls.length;
              await expect(readsFor(first)).resolves.toHaveLength(0);
              await expect(readsFor(second)).resolves.toHaveLength(0);
              const overlapping = await handle(first);
              expect(overlapping.state).toBe("dispatching");
              await expect(handle(second)).resolves.toEqual({
                id: secondRequest.eventId,
                state: "queued",
              });
              expect(provider).toHaveBeenCalledTimes(calls);
            };
            await expect(
              subject.processCustomerMessage(first, randomUUID()),
            ).resolves.toBeUndefined();
            const beforeRecovery = provider.mock.calls.length;
            await expect(handle(second)).resolves.toEqual({
              id: second,
              state: "queued",
            });
            expect(provider).toHaveBeenCalledTimes(beforeRecovery);
            await expect(readsFor(first)).resolves.toHaveLength(0);
            await expect(readsFor(second)).resolves.toHaveLength(0);
            const firstReply = await handle(first);
            await expect(readsFor(first)).resolves.toHaveLength(1);
            await expect(readsFor(second)).resolves.toHaveLength(0);
            await verifyOutput(firstReply.id, outlineOutput);
            expect(await crm.task.get(scope)).toMatchObject({
              stageId: "outline",
              assigneeId: workEmployee,
            });
            await expect(chat.pending(second)).resolves.toMatchObject({
              messageId: second,
            });
            const secondReply = await handle(second);
            expect(secondReply.id).not.toBe(firstReply.id);
            expect(secondReply.state).toBe("delivered");
            expect(await worker.findExecution(secondReply.id)).toMatchObject({
              stageId: "outline",
              eventId: secondRequest.eventId,
            });
            expect(
              (await links(secondReply.id)).map(
                (row) => row.socialModuleMessageId,
              ),
            ).toContain(second);
            await verifyOutput(secondReply.id, outlineOutput);
            await expect(readsFor(second)).resolves.toHaveLength(1);
            await expectSocialInput(first, second);
            await expect(
              subject.customerWork.pendingForMessage({
                messageId: second,
                threadId: chat.threadId,
              }),
            ).resolves.toBeNull();
            const calls = provider.mock.calls.length;
            const balance = await billing.walletsToCurrencies.total(
              storeWallet,
              usd.id,
            );
            const beforeReplay = (await worker.findForTask(scope))
              .map((row) => row.id)
              .sort();
            for (const request of [firstRequest, secondRequest]) {
              const repeat = await worker.dispatch(request);
              expect([request.eventId, ...beforeReplay]).toContain(repeat.id);
              await expect(
                subject.handleChatInput(workEmployee, {
                  kind: "message",
                  id: request.eventId,
                }),
              ).resolves.toBeFalsy();
              await expect(readsFor(request.eventId)).resolves.toHaveLength(1);
            }
            expect(
              (await worker.findForTask(scope)).map((row) => row.id).sort(),
            ).toEqual(beforeReplay);
            expect(provider).toHaveBeenCalledTimes(calls);
            expect(
              await billing.walletsToCurrencies.total(storeWallet, usd.id),
            ).toBe(balance);
          }
          if (scenario === "accepted decision") {
            const chat = await openDiscussion();
            const { scope } = chat;
            const assign = async (assigneeId: string) =>
              subject.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdAssigneeUpdate.execute(
                owner.id,
                {
                  ...scope,
                  assigneeId,
                  expectedRevision: (await crm.task.get(scope)).revision,
                  operationKey: randomUUID(),
                },
              );
            const participantRows = () =>
              rbac.subjectsToCrmModuleTasks.find({
                params: {
                  filters: {
                    and: [
                      {
                        column: "crmModuleTaskId",
                        method: "eq",
                        value: scope.taskId,
                      },
                    ],
                  },
                },
              });
            await worker.dispatch(await chat.nextEntry());
            const initialParticipants = await participantRows();
            const managerRow = initialParticipants.find(
              (row) => row.variant === "default" && row.subjectId === owner.id,
            );
            expect(managerRow).toBeDefined();
            const agentRow = initialParticipants.find(
              (row) => row.variant === "active",
            )!;
            const question = await chat.post(questions.clarify);
            const answer = await handle(question);
            await verifyOutput(
              answer.id,
              "Please send the business description and current offer.",
            );
            const confirmed = await chat.post(questions.confirm);
            await chat.pending(confirmed);
            let manualMessage: string | undefined;
            takeOverDuringGeneration = async () => {
              // This new message arrives before handover and cannot invalidate the earlier Decision.
              await chat.post("One more detail about the customer.");
              await assign(owner.id);
              manualMessage = await chat.post(
                "Please let the manager handle this.",
              );
              expect(
                await subject.customerWork.pendingForMessage({
                  messageId: manualMessage,
                  threadId: chat.threadId,
                }),
              ).toBeNull();
              const rows = await participantRows();
              expect(
                rows.filter((row) => row.variant === "active"),
              ).toHaveLength(1);
              expect(rows).toContainEqual(
                expect.objectContaining({
                  id: agentRow.id,
                  subjectId: workEmployee,
                  variant: "default",
                }),
              );
              expect(rows).toContainEqual(
                expect.objectContaining({
                  id: managerRow!.id,
                  subjectId: owner.id,
                  variant: "active",
                }),
              );
            };
            const delivered = await handle(confirmed);
            if (providerFailure) throw providerFailure;
            expect(delivered.state).toBe("delivered");
            await expect(readsFor(confirmed)).resolves.toHaveLength(1);
            await expect(readsFor(manualMessage!)).resolves.toHaveLength(0);
            await verifyOutput(delivered.id, outlineOutput);
            expect(await crm.task.get(scope)).toMatchObject({
              stageId: "outline",
              assigneeId: owner.id,
              timer: null,
            });
            const calls = provider.mock.calls.length;
            await expect(
              subject.handleChatInput(workEmployee, {
                kind: "message",
                id: confirmed,
              }),
            ).resolves.toBeFalsy();
            await assign(workEmployee);
            expect(provider.mock.calls).toHaveLength(calls);
            const rows = await participantRows();
            expect(rows.filter((row) => row.variant === "active")).toHaveLength(
              1,
            );
            expect(rows).toContainEqual(
              expect.objectContaining({
                id: agentRow.id,
                subjectId: workEmployee,
                variant: "active",
              }),
            );
            expect(rows).toContainEqual(
              expect.objectContaining({
                id: managerRow!.id,
                subjectId: owner.id,
                variant: "default",
              }),
            );
            const pendingAssessment =
              await subject.customerWork.listPendingWork(scope);
            expect(pendingAssessment).toHaveLength(1);
            const returnEvent = await crm.tasksToStages.findByIdEvent({
              id: pendingAssessment[0].eventId,
            });
            expect(returnEvent?.kind).toBe("customer-work-resumed");
            expect(returnEvent?.detail.messageId).toBeUndefined();
            await assign(owner.id);
            expect(await participantRows()).toContainEqual(
              expect.objectContaining({
                id: managerRow!.id,
                subjectId: owner.id,
                variant: "active",
              }),
            );
          }
          if (scenario === "accepted text")
            for (const handBackBeforeArrival of [false, true]) {
              const chat = await openDiscussion();
              const { scope } = chat;
              await worker.dispatch(await chat.nextEntry());
              const messageId = await chat.post(questions.clarify);
              const request = await chat.pending(messageId);
              let acceptedId = "";
              moveDuringTextReply = async () => {
                const pending = (await worker.findForTask(scope)).filter(
                  (row) =>
                    row.eventId === request.eventId &&
                    row.state === "dispatching" &&
                    row.stepKey === "reply",
                );
                expect(pending).toHaveLength(1);
                acceptedId = pending[0].id;
                await subject.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdAssigneeUpdate.execute(
                  owner.id,
                  {
                    ...scope,
                    expectedRevision: (await crm.task.get(scope)).revision,
                    assigneeId: owner.id,
                    operationKey: randomUUID(),
                  },
                );
                const manual = await crm.task.get(scope);
                await subject.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdTransitionCreate.execute(
                  owner.id,
                  {
                    ...scope,
                    actionId: "advance",
                    reason: "Manager confirmed the scope directly",
                    evidence: "Approved scope",
                    expectedRevision: manual.revision,
                    expectedAssignmentRevision: manual.assignmentRevision,
                    operationKey: randomUUID(),
                  },
                );
                expect(await crm.task.get(scope)).toMatchObject({
                  stageId: "outline",
                  assigneeId: owner.id,
                });
                if (handBackBeforeArrival) {
                  await subject.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdAssigneeUpdate.execute(
                    owner.id,
                    {
                      ...scope,
                      assigneeId: workEmployee,
                      expectedRevision: (await crm.task.get(scope)).revision,
                      operationKey: randomUUID(),
                    },
                  );
                }
              };
              const total = () =>
                billing.walletsToCurrencies.total(storeWallet, usd.id);
              const before = await total();
              const reply = await handle(messageId);
              expect(reply).toEqual({ id: acceptedId, state: "delivered" });
              const outputId = await verifyOutput(
                reply.id,
                "Please send the business description and current offer.",
              );
              const where = {
                params: {
                  filters: {
                    and: [
                      {
                        column: "messageId",
                        method: "eq" as const,
                        value: outputId,
                      },
                    ],
                  },
                },
              };
              expect(
                (await social.threadsToMessages.find(where)).map(
                  (row) => row.threadId,
                ),
              ).toEqual([chat.threadId]);
              expect(
                (await social.chatsToMessages.find(where)).map(
                  (row) => row.chatId,
                ),
              ).toEqual([chat.chatId]);
              const [author] = await social.profilesToMessages.find(where);
              expect(
                await rbac.subjectsToSocialModuleProfiles.find({
                  params: {
                    filters: {
                      and: [
                        {
                          column: "socialModuleProfileId",
                          method: "eq",
                          value: author.profileId,
                        },
                        {
                          column: "subjectId",
                          method: "eq",
                          value: workEmployee,
                        },
                      ],
                    },
                  },
                }),
              ).toHaveLength(1);
              expect(await crm.task.get(scope)).toMatchObject({
                status: "active",
                stageId: "outline",
                assigneeId: handBackBeforeArrival ? workEmployee : owner.id,
                timer: null,
              });
              const handbackWork =
                await subject.customerWork.listPendingWork(scope);
              expect(handbackWork).toHaveLength(handBackBeforeArrival ? 1 : 0);
              if (handBackBeforeArrival)
                expect(
                  (
                    await crm.tasksToStages.findByIdEvent({
                      id: handbackWork[0].eventId,
                    })
                  )?.kind,
                ).toBe("customer-work-resumed");
              const after = await total();
              expect(new Decimal(after).lt(before)).toBe(true);
              const payments = () =>
                worker.transactionLinks.find({
                  params: {
                    filters: {
                      and: [
                        {
                          column: "executionId",
                          method: "eq",
                          value: reply.id,
                        },
                        {
                          column: "variant",
                          method: "eq",
                          value: "customer-payment",
                        },
                      ],
                    },
                  },
                });
              const [charge] = await payments();
              expect(
                new Decimal(
                  (await billing.transaction.findByIdReceipt({
                    id: charge.billingModuleTransactionId,
                  }))!.amount,
                ).isZero(),
              ).toBe(true);
              const calls = provider.mock.calls.length;
              await expect(
                subject.handleChatInput(workEmployee, {
                  kind: "message",
                  id: request.eventId,
                }),
              ).resolves.toBeFalsy();
              expect(provider.mock.calls).toHaveLength(calls);
              expect(await total()).toBe(after);
              expect(await payments()).toHaveLength(1);
              expect(
                (await links(reply.id)).filter(
                  (row) => row.variant === "output",
                ),
              ).toHaveLength(1);
            }
          if (
            scenario === "due reminder" ||
            scenario === "due deadline" ||
            scenario === "late response"
          ) {
            const terminal = scenario !== "due reminder";
            const discussion = await openDiscussion();
            await worker.dispatch(await discussion.nextEntry());
            const original = await crm.task.get(discussion.scope);
            expect(original.status).toBe("waiting");
            expect(original.timer?.kind).toBe(
              terminal ? "deadline" : "reminder",
            );
            const due = new Date(Date.now() + 1500);
            await tx
              .update(Task)
              .set({
                nextActionAt: due,
                deadlineAt: terminal ? due : new Date(due.getTime() + 60_000),
              })
              .where(eq(Task.id, discussion.scope.taskId));
            const waitForDue = () =>
              new Promise((resolve) =>
                setTimeout(
                  resolve,
                  Math.max(0, due.getTime() - Date.now() + 10),
                ),
              );
            if (scenario === "late response") await waitForDue();
            const messageId = await discussion.post(questions.clarify);
            const published = (await delivery.scope(messageId))?.publishedAt;
            if (!published || !original.timer)
              throw new Error("Missing published message or waiting timer");
            const [timing] = await tx.execute<{ onTime: boolean }>(
              sql`SELECT ${published}::timestamp < ${due.toISOString()}::timestamp AS "onTime"`,
            );
            if (scenario === "late response") {
              expect(timing.onTime).toBe(false);
              const calls = provider.mock.calls.length;
              expect(
                await worker.processTaskTimer({
                  ...discussion.scope,
                  timerKey: original.timer.key,
                }),
              ).toMatchObject({
                applied: true,
                task: { status: "closed", outcome: "closed-without-result" },
              });
              await expect(
                subject.handleChatInput(workEmployee, {
                  kind: "message",
                  id: messageId,
                }),
              ).resolves.toBeFalsy();
              expect(provider.mock.calls).toHaveLength(calls);
              throw rollback;
            }
            expect(timing.onTime).toBe(true);
            await expect(discussion.pending(messageId)).resolves.toMatchObject({
              messageId,
            });
            await waitForDue();
            const timerEvents = () =>
              crm.tasksToStages.findEvents({
                params: {
                  filters: {
                    and: [
                      {
                        column: "taskId",
                        method: "eq",
                        value: discussion.scope.taskId,
                      },
                      { column: "kind", method: "eq", value: "reminder-due" },
                    ],
                  },
                },
              });
            const before = await timerEvents();
            const result = await worker.processTaskTimer({
              ...discussion.scope,
              timerKey: original.timer.key,
            });
            expect(result.applied).toBe(false);
            expect(result.event).toBeNull();
            expect((await timerEvents()).map((row) => row.id)).toEqual(
              before.map((row) => row.id),
            );
            const reply = await handle(messageId);
            expect(reply.state).toBe("delivered");
            await expect(readsFor(messageId)).resolves.toHaveLength(1);
          }
          if (scenario === "stage outcomes") {
            const discussion = await openDiscussion();
            const stageIdentities = async () =>
              Promise.all(
                ["scope", "outline", "review"].map(async (key) => {
                  const row = await crm.tasksToStages.stateForTask(
                    discussion.scope.taskId,
                    key,
                  );
                  if (!row) throw new Error("Missing stage state for " + key);
                  return row.id;
                }),
              );
            const initialStageRows = await stageIdentities();
            const greeting = await worker.dispatch(
              await discussion.nextEntry(),
            );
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
            const reply = await handle(messageId);
            expect(reply.state).toBe("delivered");
            const firstResults = (
              await worker.findForTask(discussion.scope)
            ).filter(({ eventId }) => eventId === request.eventId);
            expect(firstResults).toHaveLength(2);
            expect(await stageIdentities()).toEqual(initialStageRows);
            const check = firstResults.find(
              ({ stepKey }) => stepKey === "stage-check",
            );
            expect(check).toMatchObject({
              providerMode: "identity",
              providerIdentityId: expect.any(String),
              credentialVersion: expect.any(String),
              state: "delivered",
              stageId: "scope",
              executorId: workEmployee,
              requesterId: discussion.buyer.id,
              result: { text: '{"route":"stay_reply"}' },
            });
            for (const execution of firstResults) {
              expect(await links(execution.id)).toContainEqual(
                expect.objectContaining({
                  variant: "input",
                  socialModuleMessageId: messageId,
                }),
              );
              const transactions = await worker.transactionIds(execution.id);
              expect(transactions.get("reservation")).toBeTruthy();
              const charge = await billing.transaction.findByIdReceipt({
                id: transactions.get("customer-payment")!,
              });
              expect(new Decimal(charge!.amount).isZero()).toBe(true);
            }
            await verifyOutput(
              reply.id,
              "Please send the business description and current offer.",
            );
            expect(await crm.task.get(discussion.scope)).toMatchObject({
              stageId: "scope",
              assigneeId: workEmployee,
              status: "waiting",
              timer: expect.objectContaining({ kind: "reminder" }),
            });
            const storeAfter = await billing.walletsToCurrencies.total(
              storeWallet,
              usd.id,
            );
            expect(new Decimal(storeAfter).lt(storeBefore)).toBe(true);
            const calls = provider.mock.calls.length;
            await expect(
              subject.handleChatInput(workEmployee, {
                kind: "message",
                id: request.eventId,
              }),
            ).resolves.toBeFalsy();
            expect(provider).toHaveBeenCalledTimes(calls);
            expect(
              await billing.walletsToCurrencies.total(storeWallet, usd.id),
            ).toBe(storeAfter);

            const previousTimer = (await crm.task.get(discussion.scope)).timer!;
            const confirmation = await discussion.post(questions.confirm);
            await expect(
              worker.processTaskTimer({
                ...discussion.scope,
                timerKey: previousTimer.key,
              }),
            ).resolves.toMatchObject({
              applied: false,
              task: { status: "waiting" },
            });
            const confirmationRequest = await discussion.pending(confirmation);
            const acknowledgeOldAssignment = jest.fn(async () => {
              await expect(readsFor(confirmation)).resolves.toHaveLength(0);
              const continuation =
                await subject.customerWork.stageEntryContinuation(
                  confirmationRequest.eventId,
                );
              expect(continuation).toMatchObject({ assigneeId: workEmployee });
              await expect(
                subject.customerWork.ack({
                  eventId: confirmationRequest.eventId,
                  messageId: confirmation,
                  stale: true,
                }),
              ).resolves.toBe(false);
              await expectSocialInput(confirmation);
            });
            checkConcurrentAck = acknowledgeOldAssignment;
            const entered = await handle(confirmation);
            checkConcurrentAck = undefined;
            expect(acknowledgeOldAssignment).toHaveBeenCalledTimes(1);
            const executions = await worker.findForTask(discussion.scope);
            expect(await stageIdentities()).toEqual(initialStageRows);
            const advanced = executions.find(
              ({ eventId, stepKey }) =>
                eventId === confirmationRequest.eventId &&
                stepKey === "stage-check",
            );
            expect(advanced).toMatchObject({
              stageId: "scope",
              stepKey: "stage-check",
              result: { text: '{"route":"advance_reply"}' },
            });
            expect(await crm.task.get(discussion.scope)).toMatchObject({
              stageId: "outline",
              assigneeId: workEmployee,
            });
            expect(
              await crm.tasksToStages.stageStates(discussion.scope.taskId),
            ).toEqual({
              scope: "completed",
              outline: "current",
              review: "pending",
            });
            expect(await worker.findExecution(entered.id)).toMatchObject({
              stageId: "outline",
              executorId: workEmployee,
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
            await verifyOutput(entered.id, outlineOutput);
            await expect(readsFor(confirmation)).resolves.toHaveLength(1);
            expect(
              executions.filter(
                ({ eventId }) => eventId === confirmationRequest.eventId,
              ),
            ).toHaveLength(2);
            const balanceAfterAdvance = await billing.walletsToCurrencies.total(
              storeWallet,
              usd.id,
            );
            const callsAfterAdvance = provider.mock.calls.length;
            const repeated = await worker.dispatch(confirmationRequest);
            expect(repeated.state).toBe("delivered");
            expect([confirmation, entered.id]).toContain(repeated.id);
            expect(
              (await worker.findForTask(discussion.scope))
                .map((row) => row.id)
                .sort(),
            ).toEqual(executions.map((row) => row.id).sort());
            expect(provider).toHaveBeenCalledTimes(callsAfterAdvance);
            expect(
              await billing.walletsToCurrencies.total(storeWallet, usd.id),
            ).toBe(balanceAfterAdvance);

            const reviewMessage = await discussion.post(
              "Please review the outline.",
            );
            const reviewReply = await handle(reviewMessage);
            await verifyOutput(reviewReply.id, reviewOutput);
            expect(await stageIdentities()).toEqual(initialStageRows);
            expect(
              await crm.tasksToStages.stageStates(discussion.scope.taskId),
            ).toEqual({
              scope: "completed",
              outline: "completed",
              review: "current",
            });
            const approval = await discussion.post(
              "I accept the reviewed outline.",
            );
            await handle(approval);
            const unpaidTask = await crm.task.get(discussion.scope);
            expect(unpaidTask.status).not.toBe("closed");
            expect(unpaidTask.stageId).toBe("review");
            const orderId = unpaidTask.orderId!;
            const work = ecommerce.order.work;
            expect(await work.findByOrder(orderId)).toMatchObject({
              paid: null,
            });
            expect(
              await ecommerce.order.findById({ id: orderId }),
            ).toMatchObject({ status: "delivering" });
            const scope = {
              ...discussion.scope,
              orderId,
              customerId: discussion.buyer.id,
            };
            const draft = await work.publishResult({
              ...scope,
              actorId: workEmployee,
              operationKey: randomUUID(),
              currencyId: usd.id,
              price: "3",
              original: {
                name: "brief.txt",
                mimeType: "text/plain",
                bytes: Buffer.from(reviewOutput),
              },
              preview: {
                name: "preview.txt",
                mimeType: "text/plain",
                bytes: Buffer.from("Brief preview"),
              },
            });
            try {
              const invoiceId = await work.requestFixedResultPayment({
                ...scope,
                fileId: draft.id,
              });
              const checkout = async () =>
                (await work.findByOrder(orderId))?.paymentConversation;
              await subject.customerWork.execute(discussion.buyer.id, {
                ...discussion.scope,
                operation: "chat-checkout",
                operationKey: randomUUID(),
                input: { kind: "begin" },
              });
              const webPromptId = (await checkout())?.promptId;
              if (!webPromptId)
                throw new Error("Missing checkout payment-method prompt");
              const prompt = await social.message.findById({ id: webPromptId });
              const first =
                prompt &&
                readOrderCheckoutButtons(prompt)
                  ?.flat()
                  .find((button) => "callback_data" in button);
              if (!first || !("callback_data" in first))
                throw new Error("Expected a visible payment method");
              const operationKey = randomUUID();
              const choice = {
                kind: "button" as const,
                messageId: webPromptId,
                value: first.callback_data,
              };
              const buyerFields = () =>
                social.profilesToMessages
                  .find({
                    params: {
                      filters: {
                        and: [
                          {
                            column: "profileId",
                            method: "eq",
                            value: discussion.buyerProfileId,
                          },
                          { column: "variant", method: "eq", value: "default" },
                        ],
                      },
                    },
                  })
                  .then((rows) => rows.map((row) => row.messageId).sort());
              const beforeClick = await buyerFields();
              const webClick = () =>
                subject.customerWork.execute(discussion.buyer.id, {
                  ...discussion.scope,
                  operation: "chat-checkout",
                  operationKey,
                  input: choice,
                });
              await webClick();
              const afterWeb = await checkout();
              expect(afterWeb?.promptId).not.toBe(webPromptId);
              await webClick();
              expect(await checkout()).toEqual(afterWeb);
              await expect(
                subject.customerWork.execute(discussion.buyer.id, {
                  ...discussion.scope,
                  operation: "chat-checkout",
                  operationKey: randomUUID(),
                  input: choice,
                }),
              ).rejects.toThrow();
              expect(await checkout()).toEqual(afterWeb);
              const webAction = uuidV5(
                `chat-button:${discussion.buyer.id}:web`,
                operationKey,
              );
              const actorLinks = (actionId: string) =>
                social.profilesToActions.find({
                  params: {
                    filters: {
                      and: [
                        { column: "actionId", method: "eq", value: actionId },
                      ],
                    },
                  },
                });
              expect(
                (await actorLinks(webAction)).map((row) => row.profileId),
              ).toEqual([discussion.buyerProfileId]);
              await expect(
                subject.handleChatInput(owner.id, {
                  kind: "action",
                  id: webAction,
                }),
              ).rejects.toThrow();
              if (!afterWeb?.promptId)
                throw new Error("Expected the next checkout prompt");
              const tgPrompt = await social.message.findById({
                id: afterWeb.promptId,
              });
              const telegramChoice =
                tgPrompt &&
                readOrderCheckoutButtons(tgPrompt)
                  ?.flat()
                  .find((button) => "callback_data" in button);
              if (!telegramChoice || !("callback_data" in telegramChoice))
                throw new Error("Expected checkout navigation");
              const account = String(
                BigInt("0x" + randomUUID().replaceAll("-", "").slice(0, 12)),
              );
              const telegramIdentity = await rbac.identity.create({
                data: { provider: "telegram", account },
              });
              await rbac.subjectsToIdentities.create({
                data: {
                  subjectId: discussion.buyer.id,
                  identityId: telegramIdentity.id,
                },
              });
              await bindTelegramCustomerWorkThread(subject, {
                customerId: discussion.buyer.id,
                chatId: discussion.chatId,
                threadId: discussion.threadId,
                telegramChatId: account,
              });
              const receipt = worker.modules.notification.notification;
              await receipt.createDelivery({
                id: afterWeb.promptId,
                variant: "telegram",
                reciever: account,
                sourceSystemId: "17",
                status: "sent",
              });
              const native = {
                callbackId: "stage-checkout-fixture",
                value: telegramChoice.callback_data,
                telegramChatId: account,
                telegramMessageId: "17",
              };
              await expect(
                subject.customerWork.checkoutFromTelegram({
                  ...native,
                  telegramMessageId: "18",
                }),
              ).rejects.toThrow();
              await expect(
                subject.customerWork.checkoutFromTelegram({
                  ...native,
                  telegramChatId: account + "1",
                }),
              ).rejects.toThrow();
              await subject.customerWork.checkoutFromTelegram(native);
              const tgState = await checkout();
              expect(tgState?.promptId).not.toBe(afterWeb.promptId);
              await subject.customerWork.checkoutFromTelegram(native);
              expect(await checkout()).toEqual(tgState);
              await receipt.createDelivery({
                id: webPromptId,
                variant: "telegram",
                reciever: account,
                sourceSystemId: "16",
                status: "sent",
              });
              await expect(
                subject.customerWork.checkoutFromTelegram({
                  telegramChatId: account,
                  telegramMessageId: "16",
                  callbackId: "fresh-choice-on-earlier-prompt",
                  value: first.callback_data,
                }),
              ).rejects.toThrow();
              expect(await checkout()).toEqual(tgState);
              await expect(
                subject.customerWork.checkoutFromTelegram({
                  ...native,
                  callbackId: "new-click-on-consumed-prompt",
                }),
              ).rejects.toThrow();
              expect(await checkout()).toEqual(tgState);
              const telegramAction = uuidV5(
                "telegram-checkout:" + native.callbackId,
                uuidV5.URL,
              );
              expect(
                await social.action.findById({ id: telegramAction }),
              ).toMatchObject({
                payload: {
                  input: {
                    kind: "customer-work",
                    channel: "telegram",
                    messageId: afterWeb.promptId,
                    value: native.value,
                  },
                },
              });
              expect(
                (await actorLinks(telegramAction)).map((row) => row.profileId),
              ).toEqual([discussion.buyerProfileId]);
              expect(await buyerFields()).toEqual(beforeClick);
              const lines = await ecommerce.ordersToProducts.findSelection({
                params: {
                  filters: {
                    and: [{ column: "orderId", method: "eq", value: orderId }],
                  },
                },
              });
              const quote = (await work.invoiceCheckout({
                orderId,
                customerId: scope.customerId,
                lines,
              }))!;
              const [attempt] = await tx
                .insert(PaymentIntent)
                .values({ amount: 3 })
                .returning();
              const paymentIntent = ecommerce.order.paymentIntent;
              await paymentIntent.prepareCheckoutDispatch({
                id: attempt.id,
                provider: "dummy",
                currencyId: usd.id,
                metadata: {
                  issuedInvoiceId: invoiceId,
                  ecommerceModule: {
                    orders: [{ id: orderId, orderWork: quote.checkout }],
                  },
                },
              });
              const prepared = (await paymentIntent.findById({
                id: attempt.id,
              }))!;
              expect(
                await paymentIntent.dummy({
                  entity: prepared,
                  action: "create",
                }),
              ).toMatchObject({ id: invoiceId, status: "paid" });
              await ecommerce.order.ordersToBillingModulePaymentIntents.create({
                data: { orderId, billingModulePaymentIntentId: attempt.id },
              });
              const payment = await work.confirmPayment(orderId);
              expect(payment).toMatchObject({
                invoiceId,
                paymentIntentId: attempt.id,
              });
              const finalApproval = await discussion.post(
                "Payment is complete. I accept the reviewed outline.",
              );
              const finalRequest = await discussion.pending(finalApproval);
              await expect(readsFor(finalApproval)).resolves.toHaveLength(0);
              const completedReview = await handle(finalApproval);
              await expect(readsFor(finalApproval)).resolves.toHaveLength(1);
              expect(
                (await links(completedReview.id)).filter(
                  ({ variant }) => variant === "output",
                ),
              ).toHaveLength(0);
              expect(
                await worker.findExecution(completedReview.id),
              ).toMatchObject({
                stageId: "review",
                stepKey: "stage-check",
              });
              expect(await crm.task.get(discussion.scope)).toMatchObject({
                status: "closed",
                outcome: "completed",
              });
              expect(
                await ecommerce.order.findById({ id: orderId }),
              ).toMatchObject({ type: "history", status: "completed" });
              expect(await work.findByOrder(orderId)).toMatchObject({
                state: "completed",
                paid: payment,
                resultInvoice: { id: invoiceId },
              });
              const afterCompletion = provider.mock.calls.length;
              await expect(
                subject.handleChatInput(workEmployee, {
                  kind: "message",
                  id: finalRequest.eventId,
                }),
              ).resolves.toBeFalsy();
              expect(provider).toHaveBeenCalledTimes(afterCompletion);
              expect(await work.confirmPayment(orderId)).toEqual(payment);
            } finally {
              for (const id of [draft.originalFileId, draft.previewFileId]) {
                await purgePrivateFileFixture(
                  subject.modules.fileStorage.file,
                  {
                    id,
                  },
                );
              }
            }

            const declining = await openDiscussion();
            await worker.dispatch(await declining.nextEntry());
            const refusalMessage = await declining.post(
              "I have reviewed these details. ".repeat(245) + questions.refuse,
            );
            const refusalRequest = await declining.pending(refusalMessage);
            await expect(readsFor(refusalMessage)).resolves.toHaveLength(0);
            const refused = await handle(refusalMessage);
            await expect(readsFor(refusalMessage)).resolves.toHaveLength(1);
            expect(
              (await links(refused.id)).filter(
                ({ variant }) => variant === "output",
              ),
            ).toHaveLength(0);
            const callsAfterRefusal = provider.mock.calls.length;
            await expect(
              subject.handleChatInput(workEmployee, {
                kind: "message",
                id: refusalRequest.eventId,
              }),
            ).resolves.toBeFalsy();
            expect(provider).toHaveBeenCalledTimes(callsAfterRefusal);
            expect(await worker.findExecution(refused.id)).toMatchObject({
              stepKey: "stage-check",
              eventId: refusalMessage,
              result: {
                text: '{"route":"cancel"}',
              },
            });
            expect(await crm.task.get(declining.scope)).toMatchObject({
              stageId: "scope",
              status: "closed",
              outcome: "closed-without-result",
            });
            expect(
              await crm.tasksToStages.stageStates(declining.scope.taskId),
            ).toEqual({
              scope: "closed",
              outline: "pending",
              review: "pending",
            });

            const failedChat = await openDiscussion();
            await worker.dispatch(await failedChat.nextEntry());
            const failedMessage = await failedChat.post(questions.clarify);
            provider.mockImplementationOnce(async () =>
              Response.json(
                { error: { message: "Invalid fixture credentials" } },
                { status: 401 },
              ),
            );
            const failed = await handle(failedMessage);
            expect(failed.state).toBe("failed");
            await expect(readsFor(failedMessage)).resolves.toHaveLength(0);
            const failedCalls = provider.mock.calls.length;
            const failedPostings = await worker.transactionIds(failed.id);
            const failedEventExecutions = () =>
              worker
                .findForTask(failedChat.scope)
                .then((runs) =>
                  runs
                    .filter((run) => run.eventId === failedMessage)
                    .map((run) => run.id),
                );
            const failedRuns = await failedEventExecutions();
            expect(failedRuns).toContain(failed.id);
            await expect(
              subject.processCustomerMessage(failedMessage),
            ).resolves.toBeUndefined();
            expect(provider).toHaveBeenCalledTimes(failedCalls);
            await expect(readsFor(failedMessage)).resolves.toHaveLength(0);
            await expect(failedEventExecutions()).resolves.toEqual(failedRuns);
            await expect(worker.transactionIds(failed.id)).resolves.toEqual(
              failedPostings,
            );

            const silence = await openDiscussion();
            await worker.dispatch(await silence.nextEntry());
            const expireAt = new Date(Date.now() - 1000);
            await tx
              .update(Task)
              .set({
                nextActionAt: expireAt,
                deadlineAt: expireAt,
                waitingSince: new Date(Date.now() - 86400000),
              })
              .where(eq(Task.id, silence.scope.taskId));
            const waiting = await crm.task.get(silence.scope);
            expect(waiting.timer?.kind).toBe("reminder");
            const reminder = await worker.processTaskTimer({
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
            const secondReminderStartedAt = Date.now();
            const second = await worker.processTaskTimer({
              ...silence.scope,
              timerKey: reminder.task.timer!.key,
            });
            expect(second.task).toMatchObject({
              status: "waiting",
              timer: { kind: "deadline" },
            });
            expect(second.task.deadlineAt!.getTime()).toBeGreaterThanOrEqual(
              secondReminderStartedAt + 60000,
            );
            expect(second.task.deadlineAt!.getTime()).toBeLessThanOrEqual(
              Date.now() + 60000,
            );
            expect(
              await subject.customerWork.deliverReminder({
                ...silence.scope,
                eventId: second.event!.id,
              }),
            ).toBeDefined();
            await tx
              .update(Task)
              .set({ nextActionAt: expireAt, deadlineAt: expireAt })
              .where(eq(Task.id, silence.scope.taskId));
            const due = await crm.task.get(silence.scope);
            const expiry = { ...silence.scope, timerKey: due.timer!.key };
            await expect(
              worker.processTaskTimer(expiry),
            ).resolves.toMatchObject({
              applied: true,
              event: null,
              task: { status: "closed", outcome: "closed-without-result" },
            });
            await expect(
              worker.processTaskTimer(expiry),
            ).resolves.toMatchObject({
              applied: false,
            });
            expect(
              await crm.tasksToStages.stageStates(silence.scope.taskId),
            ).toEqual({
              scope: "closed",
              outline: "pending",
              review: "pending",
            });
            for (const { scope } of [declining, silence]) {
              const closed = await crm.task.get(scope);
              expect(
                await ecommerce.order.findById({ id: closed.orderId! }),
              ).toMatchObject({ status: "canceled" });
              expect(
                await ecommerce.order.work.findByOrder(closed.orderId!),
              ).toMatchObject({ state: "canceled" });
            }
          }
          throw rollback;
        }),
      )
      .catch((error: unknown) => {
        if (error !== rollback) throw error;
      });
  } finally {
    provider.mockRestore();
    notify.mockRestore();
  }
});
