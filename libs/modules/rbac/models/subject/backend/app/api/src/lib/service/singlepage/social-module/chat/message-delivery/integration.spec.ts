import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { Table as Subject } from "@sps/rbac/models/subject/backend/repository/database";
import { Table as CrmTask } from "@sps/crm/models/task/backend/repository/database";
import { Table as SubjectTask } from "@sps/rbac/relations/subjects-to-crm-module-tasks/backend/repository/database";
import { Table as ProfileChat } from "@sps/social/relations/profiles-to-chats/backend/repository/database";
import {
  createAppAssembly,
  registerRecordRoute,
  withConsistencyDatabase,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { Provider as KvProvider } from "@sps/providers-kv";
import {
  AUDIO_TRANSCRIPTION_ACTION_TYPE,
  AUDIO_TRANSCRIPTION_METADATA_KEY,
  DATABASE_OPTIONS,
  KV_PROVIDER,
} from "@sps/shared-utils";
import {
  createService,
  configureSubjectRecordAccess,
} from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import { criteria } from "../../../ecommerce/customer-work/utils";
import { route as chatRoute } from "@sps/social/models/chat/sdk/model";
import { route as messageRoute } from "@sps/social/models/message/sdk/model";
import { Service as ChatMembership } from "../../../../startup/social-module/chat/membership";
import { Service as ChatGrants } from "../../../../startup/social-module/chat/grants";
import { MessageNotification } from "../../../../startup/social-module/chat/message-notification";
import { TelegramMessageDelivery } from "../../../../startup/telegram/message-delivery";

it("stores one private signal with the message and resumes it only after the SDK links arrive", async () => {
  expect(["localhost", "127.0.0.1", "::1"]).toContain(DATABASE_OPTIONS.host);
  const assembly = createAppAssembly();
  configureSubjectRecordAccess(assembly);
  registerRecordRoute(chatRoute);
  registerRecordRoute(messageRoute);
  const subject = createService(assembly);
  const social = subject.modules.social;
  const membership = new ChatMembership(subject);
  const grants = new ChatGrants(subject);
  const channels = subject.modules.broadcast.channel;
  const human = jest
    .spyOn(MessageNotification.prototype, "deliver")
    .mockResolvedValue();
  const telegram = jest
    .spyOn(TelegramMessageDelivery.prototype, "deliver")
    .mockResolvedValue();
  const delivery = subject.messageDelivery;
  const rollback = new Error("Rollback message delivery fixtures");
  social.message.configureDelivery({
    created: (id) => delivery.publish(id),
    linked: (id) => delivery.linked(id),
  });
  let messageId = "";
  try {
    try {
      await getDrizzle({}).transaction((tx) =>
        withConsistencyDatabase(tx, async () => {
          const [author, recipient] = await Promise.all([
            subject.create({ data: {} }),
            subject.create({ data: {} }),
          ]);
          await tx
            .update(Subject)
            .set({ socialThreadReadsSince: new Date(0) })
            .where(eq(Subject.id, recipient.id));
          const [a, b] = await Promise.all([
            social.profile.create({ data: { slug: randomUUID() } }),
            social.profile.create({ data: { slug: randomUUID() } }),
          ]);
          for (const [member, profile] of [
            [author, a],
            [recipient, b],
          ] as const) {
            await subject.module.subjectsToSocialModuleProfiles.create({
              data: { subjectId: member.id, socialModuleProfileId: profile.id },
            });
          }
          const { socialModuleChat: chat, socialModuleDefaultThread: thread } =
            await subject.socialModuleChatLifecycleCreateChatWithDefaultThread({
              subjectId: author.id,
              data: { slug: randomUUID(), variant: "default" },
              requestedSocialModuleProfileId: a.id,
              autoBootstrapProfile: false,
            });
          await membership.invite({
            subjectId: author.id,
            chatId: chat.id,
            profileId: b.id,
            history: "all",
          });
          const [assignment] = await tx.execute<{ at: string }>(
            sql`select clock_timestamp()::timestamp::text as at`,
          );
          const message = await social.message.create({
            data: { description: "isolated delivery" },
          });
          messageId = message.id;
          const [channel] = await channels.find(
            criteria({ slug: "rbac-social-message-delivery" }),
          );
          const isolated = await channels.create({
            data: { slug: randomUUID(), title: randomUUID() },
          });
          await channels.queue.publish({
            channelId: isolated.id,
            key: message.id,
            payload: message.id,
            announce: false,
          });
          expect(await channels.queue.nextDeliveryDelay(isolated.id, 1)).toBe(
            0,
          );
          const [held] = await channels.queue.reserve({
            channelId: isolated.id,
            concurrency: 1,
            leaseSeconds: 30,
          });
          expect(
            await channels.queue.nextDeliveryDelay(isolated.id, 1),
          ).toBeGreaterThan(0);
          expect(await channels.queue.start(held)).toBe(true);
          expect(await channels.queue.acknowledge(held)).toBe(true);
          expect(
            await channels.queue.nextDeliveryDelay(isolated.id, 1),
          ).toBeUndefined();
          const receipt = async () =>
            (await channels.queue.states(channel.id, [message.id]))[0];
          expect((await receipt()).payload).toBe(message.id);
          expect(human).not.toHaveBeenCalled();
          await delivery["consume"](message.id);
          expect(await receipt()).toMatchObject({
            finishedAt: expect.any(Date),
            startedAt: null,
          });
          await social.chatsToMessages.create({
            data: { chatId: chat.id, messageId: message.id },
          });
          await social.threadsToMessages.append({
            data: { threadId: thread.id, messageId: message.id },
          });
          await delivery["consume"](message.id);
          expect(human).not.toHaveBeenCalled();
          await social.profilesToMessages.create({
            data: { profileId: a.id, messageId: message.id },
          });
          await grants.newMessage(chat.id, message.id);
          expect((await receipt()).finishedAt).toBeNull();
          await delivery["consume"](message.id);
          expect(human).toHaveBeenCalledTimes(1);
          expect(human).toHaveBeenCalledWith({
            subjectId: recipient.id,
            profileId: b.id,
            chatId: chat.id,
            threadId: thread.id,
            messageId: message.id,
          });
          expect(telegram).toHaveBeenCalledTimes(1);
          expect(await receipt()).toMatchObject({
            finishedAt: expect.any(Date),
            startedAt: expect.any(Date),
          });
          await delivery.linked(message.id);
          await delivery["consume"](message.id);
          expect(human).toHaveBeenCalledTimes(1);
          const address = {
            subjectId: recipient.id,
            profileId: b.id,
            chatId: chat.id,
            threadId: thread.id,
            messageId: message.id,
          };
          await expect(delivery.canNotifyHuman(address)).resolves.toBe(true);
          await expect(
            delivery.canNotifyHuman({ ...address, threadId: randomUUID() }),
          ).resolves.toBe(false);
          await expect(
            delivery.canNotifyHuman({ ...address, profileId: a.id }),
          ).resolves.toBe(false);
          await tx
            .update(Subject)
            .set({
              socialThreadReadsSince: new Date(
                message.createdAt.getTime() + 1000,
              ),
            })
            .where(eq(Subject.id, recipient.id));
          await expect(delivery.canNotifyHuman(address)).resolves.toBe(false);
          await tx
            .update(Subject)
            .set({ socialThreadReadsSince: new Date(0) })
            .where(eq(Subject.id, recipient.id));
          const [task] = await tx
            .insert(CrmTask)
            .values({
              openingKey: randomUUID(),
              openingDigest: "",
              stageId: "work",
              status: "active",
              assigneeKind: "human",
              assignmentRevision: 1,
            })
            .returning();
          const signal = await receipt();
          const [published] = await tx.execute<{ afterAssignment: boolean }>(
            sql`select ${signal.createdAtExact}::timestamp >= ${assignment.at}::timestamp as "afterAssignment"`,
          );
          expect(published.afterAssignment).toBe(true);
          await social.threadsToCrmModuleTasks.create({
            data: { threadId: thread.id, crmModuleTaskId: task.id },
          });
          await tx.insert(SubjectTask).values({
            subjectId: recipient.id,
            crmModuleTaskId: task.id,
            variant: "active",
            updatedAt: sql`${assignment.at}::timestamp`,
          });
          const auth = {
            cutoff: signal.createdAtExact,
            profiles: [b.id],
            support: false,
            task: {
              id: task.id,
              role: "active" as const,
              assignmentRevision: 1,
            },
          };
          // A task discussion requires its scoped role grant even if the actor
          // could previously read the ordinary chat records.
          await expect(
            subject.chatActivityRead.canNotifyUnread(address, auth),
          ).resolves.toBe(false);
          await grants.grantScoped(recipient.id, chat.id);
          await expect(
            subject.chatActivityRead.canNotifyUnread(address, auth),
          ).resolves.toBe(true);
          await tx
            .update(CrmTask)
            .set({ assignmentRevision: 2 })
            .where(eq(CrmTask.id, task.id));
          await expect(
            subject.chatActivityRead.canNotifyUnread(address, auth),
          ).resolves.toBe(false);
          await tx
            .update(SubjectTask)
            .set({ variant: "default" })
            .where(eq(SubjectTask.crmModuleTaskId, task.id));
          await expect(
            subject.chatActivityRead.canNotifyUnread(address, {
              ...auth,
              task: { ...auth.task, assignmentRevision: 2 },
            }),
          ).resolves.toBe(false);
          await tx.insert(SubjectTask).values({
            subjectId: recipient.id,
            crmModuleTaskId: task.id,
            variant: "customer",
          });
          const buyerAuth = {
            ...auth,
            task: { ...auth.task, role: "customer" as const },
          };
          await expect(
            subject.chatActivityRead.canNotifyUnread(address, buyerAuth),
          ).resolves.toBe(true);
          await tx
            .update(ProfileChat)
            .set({ variant: "hidden" })
            .where(eq(ProfileChat.profileId, b.id));
          await expect(
            subject.chatActivityRead.canNotifyUnread(address, buyerAuth),
          ).resolves.toBe(false);
          await tx
            .update(ProfileChat)
            .set({ variant: "default" })
            .where(eq(ProfileChat.profileId, b.id));
          await social.profilesToMessages.markRead({
            profileId: b.id,
            messageId: message.id,
          });
          await expect(
            subject.chatActivityRead.canNotifyUnread(address, buyerAuth),
          ).resolves.toBe(false);
          const {
            socialModuleChat: commandChat,
            socialModuleDefaultThread: commandThread,
          } =
            await subject.socialModuleChatLifecycleCreateChatWithDefaultThread({
              subjectId: author.id,
              data: {
                slug: randomUUID(),
                variant: "telegram",
                sourceSystemId: "-1234",
              },
              requestedSocialModuleProfileId: a.id,
              autoBootstrapProfile: false,
            });
          const target = await subject.create({ data: { variant: "agent" } });
          const bot = await social.profile.create({
            data: { slug: randomUUID(), variant: "artificial-intelligence" },
          });
          const personal = "telegram-personal-ai-agent";
          await subject.module.subjectsToSocialModuleProfiles.create({
            data: {
              subjectId: target.id,
              socialModuleProfileId: bot.id,
              variant: personal,
            },
          });
          await social.profilesToChats.create({
            data: {
              chatId: commandChat.id,
              profileId: bot.id,
              variant: personal,
            },
          });
          await grants.invite(commandChat.id, target.id, true);
          // Management of this AI profile is not delivery to its human owner.
          await subject.module.subjectsToSocialModuleProfiles.create({
            data: {
              subjectId: recipient.id,
              socialModuleProfileId: bot.id,
              variant: "management",
            },
          });
          const adapter = jest.fn().mockResolvedValue(undefined);
          delivery.configureTelegramMessage(adapter);
          const voice = await social.message.create({
            data: {
              description: "",
              metadata: {
                [AUDIO_TRANSCRIPTION_METADATA_KEY]: {
                  status: "failed",
                  confirmedParts: [{ text: "forged transcript" }],
                },
              },
            },
          });
          expect(
            voice.metadata?.[AUDIO_TRANSCRIPTION_METADATA_KEY],
          ).toBeUndefined();
          await social.message.updateMetadataIfCurrent({
            before: voice,
            namespace: AUDIO_TRANSCRIPTION_METADATA_KEY,
            value: { status: "processing" },
          });
          const edited = await social.message.update({
            id: voice.id,
            data: {
              metadata: {
                [AUDIO_TRANSCRIPTION_METADATA_KEY]: {
                  confirmedParts: [{ text: "another forged transcript" }],
                },
                label: "retained",
              },
            },
          });
          expect(edited?.metadata).toEqual({
            [AUDIO_TRANSCRIPTION_METADATA_KEY]: { status: "processing" },
            label: "retained",
          });
          await social.chatsToMessages.create({
            data: { chatId: commandChat.id, messageId: voice.id },
          });
          await social.threadsToMessages.append({
            data: { threadId: commandThread.id, messageId: voice.id },
          });
          await social.profilesToMessages.create({
            data: { profileId: a.id, messageId: voice.id },
          });
          await grants.newMessage(commandChat.id, voice.id);
          await delivery["consume"](voice.id);
          expect(adapter).not.toHaveBeenCalled();
          const [parked] = await channels.queue.states(channel.id, [voice.id]);
          expect(parked).toMatchObject({
            startedAt: null,
            finishedAt: expect.any(Date),
          });
          const rejected = await social.message.updateMetadataIfCurrent({
            before: edited!,
            namespace: AUDIO_TRANSCRIPTION_METADATA_KEY,
            value: { status: "failed", error: { retryable: true } },
          });
          await delivery["consume"](voice.id);
          const [parkedAfterRejection] = await channels.queue.states(
            channel.id,
            [voice.id],
          );
          expect(parkedAfterRejection).toMatchObject({
            startedAt: null,
            finishedAt: expect.any(Date),
          });
          const complete = () =>
            social.message.updateMetadataIfCurrent({
              before: rejected!,
              namespace: AUDIO_TRANSCRIPTION_METADATA_KEY,
              description: "/help",
              value: {
                status: "completed",
                agentTrigger: AUDIO_TRANSCRIPTION_ACTION_TYPE,
              },
            });
          const completions = await Promise.all([complete(), complete()]);
          expect(completions.filter(Boolean)).toHaveLength(1);
          await delivery["consume"](voice.id);
          expect(adapter.mock.calls).toEqual([[target.id, voice.id]]);
          await delivery.transcriptionCompleted(voice.id);
          await delivery["consume"](voice.id);
          expect(adapter.mock.calls).toEqual([[target.id, voice.id]]);
          throw rollback;
        }),
      );
    } catch (error) {
      if (error !== rollback) throw error;
    }
    expect(await social.message.findById({ id: messageId })).toBeFalsy();
    const [persistedChannel] = await channels.find(
      criteria({ slug: "rbac-social-message-delivery" }),
    );
    if (persistedChannel)
      expect(
        await channels.queue.states(persistedChannel.id, [messageId]),
      ).toEqual([]);
  } finally {
    jest.restoreAllMocks();
    await getPostgresClient().end();
    resetPostgresClient();
    const kv = new KvProvider({ type: KV_PROVIDER }).client;
    if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
  }
}, 60000);
