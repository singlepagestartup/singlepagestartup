import { randomUUID, randomInt } from "node:crypto";
import { createService } from "@sps/agent/models/agent/backend/app/api/src/lib/bootstrap";
import {
  createAppAssembly,
  withConsistencyDatabase,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { Provider as KvProvider } from "@sps/providers-kv";
import {
  DATABASE_OPTIONS,
  KV_PROVIDER,
  RBAC_JWT_SECRET,
} from "@sps/shared-utils";
import { signJwt } from "@sps/backend-utils";
import { withSocialMessageSystemMetadata } from "@sps/social/models/message/sdk/model";
import { criteria } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/customer-work/utils";
import { Service as ChatGrants } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/startup/social-module/chat/grants";
import {
  TelegramMessage,
  telegramCommandSender,
  telegramReplySource,
} from "../../startup/telegram-message";

it("binds a native button to the incoming Telegram account, topic, original bot message and eligible bot Subject and consumes its Action once", async () => {
  expect(["localhost", "127.0.0.1", "::1"]).toContain(DATABASE_OPTIONS.host);
  const agent = createService(createAppAssembly());
  const { rbac, social, notification } = agent.modules,
    subject = rbac.subject;
  const handler = new TelegramMessage(agent);
  const effects = new Map<string, string>();
  const rollback = new Error("Rollback native Telegram buttons");
  let actionId = "",
    token = "",
    senderId = "";
  const sourceKeys: string[] = [];
  const effect = jest
    .spyOn(agent, "agentSocialModuleProfileHandler")
    .mockImplementation(async (input, bot) => {
      if (!("socialModuleAction" in input))
        throw new Error("Unexpected message effect");
      expect(telegramCommandSender(senderId) === token).toBe(true);
      expect(bot?.id).toBeTruthy();
      const source = telegramReplySource()!;
      sourceKeys.push(source);
      effects.set(source, input.socialModuleAction.id);
      if (sourceKeys.length === 1)
        throw new Error("Fixture lost the response after writing the reply");
    });
  subject.telegramButtons.configure({
    accepts: (scope) => agent.acceptsTelegramButton(scope),
    run: (scope, action, access, check) =>
      handler.handleButton(scope, action, access, check),
  });
  try {
    await expect(
      getDrizzle({}).transaction((tx) =>
        withConsistencyDatabase(tx, async () => {
          const [sender, visitor] = await Promise.all([
            subject.create({ data: {} }),
            subject.create({ data: {} }),
          ]);
          senderId = sender.id;
          const fromId = String(randomInt(100000000, 999999999));
          const account = "-100" + fromId;
          const chat = await social.chat.create({
            data: {
              variant: "telegram",
              sourceSystemId: account,
              slug: randomUUID(),
            },
          });
          const thread = await social.thread.create({
            data: {
              variant: "telegram",
              sourceSystemId: "71",
              slug: randomUUID(),
            },
          });
          await social.chatsToThreads.create({
            data: { chatId: chat.id, threadId: thread.id, variant: "telegram" },
          });
          const profile = await social.profile.create({
            data: { variant: "telegram", slug: randomUUID() },
          });
          await rbac.subjectsToSocialModuleProfiles.create({
            data: { subjectId: sender.id, socialModuleProfileId: profile.id },
          });
          const membership = await social.profilesToChats.create({
            data: {
              chatId: chat.id,
              profileId: profile.id,
              variant: "telegram",
            },
          });
          const identity = await rbac.identity.create({
            data: { account: fromId, provider: "telegram" },
          });
          await rbac.subjectsToIdentities.create({
            data: { subjectId: sender.id, identityId: identity.id },
          });
          const [existing] = await social.profile.find(
            criteria({ variant: "agent", slug: "telegram-bot" }),
          );
          const bot =
            existing ??
            (await social.profile.create({
              data: { variant: "agent", slug: "telegram-bot" },
            }));
          const [owned] = await rbac.subjectsToSocialModuleProfiles.find(
            criteria({ socialModuleProfileId: bot.id, variant: "default" }),
          );
          const recipientId =
            owned?.subjectId ?? (await subject.create({ data: {} })).id;
          if (!owned)
            await rbac.subjectsToSocialModuleProfiles.create({
              data: { subjectId: recipientId, socialModuleProfileId: bot.id },
            });
          await social.profilesToChats.create({
            data: {
              chatId: chat.id,
              profileId: bot.id,
              variant: "telegram-system-agent",
            },
          });
          const message = await social.message.create({
            data: {
              description: "Fixture group controls",
              metadata: withSocialMessageSystemMetadata({
                source: "agent.telegram.system-reply",
              }),
              interaction: {
                inline_keyboard: [
                  [{ text: "Help", callback_data: "command_help" }],
                  [
                    {
                      text: "Expired order",
                      callback_data: "checkout_ec_me_pt_" + randomUUID(),
                    },
                  ],
                  [
                    {
                      text: "Unknown",
                      callback_data: "command_not_registered",
                    },
                  ],
                ],
              },
            },
          });
          await social.chatsToMessages.create({
            data: { chatId: chat.id, messageId: message.id },
          });
          await social.threadsToMessages.append({
            data: { threadId: thread.id, messageId: message.id },
          });
          await social.profilesToMessages.create({
            data: { profileId: bot.id, messageId: message.id },
          });
          const placement = {
            chatId: chat.id,
            threadId: thread.id,
            profileId: profile.id,
          };
          await notification.notification.createDelivery({
            id: message.id,
            status: "sent",
            reciever: account,
            sourceSystemId: "15",
            data: {
              socialModule: {
                placement: { chatId: chat.id, threadId: thread.id },
                thread: { sourceSystemId: "71" },
              },
            },
          });
          token = await signJwt(
            { subjectId: sender.id, type: "access", lifetimeInSeconds: 120 },
            RBAC_JWT_SECRET!,
          );
          const visitorToken = await signJwt(
            { subjectId: visitor.id, type: "access", lifetimeInSeconds: 120 },
            RBAC_JWT_SECRET!,
          );
          const click = {
            callbackId: randomUUID(),
            fromId,
            chatId: account,
            topicId: "71",
            messageId: "15",
            value: "command_help",
          };
          const source = jest.spyOn(subject, "handleChatInput");
          const submit = (data = click) =>
            subject.telegramButtons.record(sender.id, placement, data, token);
          await expect(submit()).rejects.toThrow(
            "The customer conversation could not be found",
          );
          // Telegram bootstrap grants the participant read access to this chat.
          await new ChatGrants(subject).telegramMember(
            chat.id,
            sender.id,
            membership.id,
          );
          await expect(
            subject.customerWork.assertChatAccess({
              subjectId: visitor.id,
              chatId: chat.id,
              threadId: thread.id,
              edit: false,
            }),
          ).rejects.toThrow("The customer conversation could not be found");
          for (const data of [
            { ...click, messageId: "16" },
            { ...click, topicId: "72" },
            { ...click, chatId: "-12345" },
            { ...click, fromId: "1" },
            { ...click, value: "command_referral" },
            { ...click, value: "command_not_registered" },
            {
              ...click,
              value: (
                message.interaction as {
                  inline_keyboard: { callback_data: string }[][];
                }
              ).inline_keyboard[1][0].callback_data,
            },
          ]) {
            await expect(submit(data)).rejects.toThrow();
          }
          await expect(
            subject.telegramButtons.record(
              sender.id,
              placement,
              click,
              visitorToken,
            ),
          ).rejects.toThrow();
          await expect(
            subject.telegramButtons.record(
              visitor.id,
              placement,
              click,
              visitorToken,
            ),
          ).rejects.toThrow();
          expect(source).not.toHaveBeenCalled();
          await expect(submit()).rejects.toThrow("lost the response");
          // A previous failed lease expires before recovery; use the same actual callback.
          await new Promise((resolve) => setTimeout(resolve, 1100));
          const result = await submit();
          actionId = result.id;
          const repeated = await submit();
          expect(repeated.id).toBe(result.id);
          expect(result.payload).toEqual({ label: "Help" });
          expect(sourceKeys.length).toBe(2);
          expect(effects.size).toBe(1);
          expect(
            source.mock.calls.every(
              ([recipient, input]) =>
                recipient === recipientId &&
                input.kind === "action" &&
                input.id === result.id,
            ),
          ).toBe(true);
          expect(
            await social.profilesToActions.find(criteria({ actionId })),
          ).toMatchObject([{ profileId: profile.id }]);
          expect(
            await social.chatsToActions.find(criteria({ actionId })),
          ).toMatchObject([{ chatId: chat.id }]);
          expect(
            await social.threadsToActions.find(criteria({ actionId })),
          ).toMatchObject([{ threadId: thread.id }]);
          await expect(
            subject.handleChatInput(recipientId, {
              kind: "action",
              id: result.id,
            }),
          ).rejects.toThrow("unavailable");
          const persisted = await social.action.findById({ id: result.id });
          expect(JSON.stringify(persisted).includes(token)).toBe(false);
          throw rollback;
        }),
      ),
    ).rejects.toBe(rollback);
    expect(await social.action.findById({ id: actionId })).toBeFalsy();
  } finally {
    effect.mockRestore();
    jest.restoreAllMocks();
    await getPostgresClient().end();
    resetPostgresClient();
    const kv = new KvProvider({ type: KV_PROVIDER }).client;
    if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
  }
}, 60000);
