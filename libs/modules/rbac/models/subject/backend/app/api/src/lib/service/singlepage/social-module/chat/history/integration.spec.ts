/**
 * BDD Suite: Chat history after an invitation.
 * Given: a chat invitation that limits a participant to future messages.
 * When: the new participant reads the chat or requests an earlier attachment.
 * Then: prior messages and their files remain hidden until a new invitation grants full history.
 */
import { observeRead } from "../../../../../../../../../../../../../../../tools/testing/consistency-read";
import { randomUUID } from "node:crypto";
import { Hono } from "hono";
import { and, eq } from "drizzle-orm";
import { Table as File } from "@sps/file-storage/models/file/backend/repository/database";
import { Table as Subject } from "@sps/rbac/models/subject/backend/repository/database";
import { Table as SubjectRole } from "@sps/rbac/relations/subjects-to-roles/backend/repository/database";
import { Table as SubjectProfile } from "@sps/rbac/relations/subjects-to-social-module-profiles/backend/repository/database";
import {
  createAppAssembly,
  withConsistencyDatabase,
  registerRecordRoute,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { Provider as KvProvider } from "@sps/providers-kv";
import { DATABASE_OPTIONS, KV_PROVIDER } from "@sps/shared-utils";
import { Table as Profile } from "@sps/social/models/profile/backend/repository/database";
import { route as membershipRoute } from "@sps/social/relations/profiles-to-chats/sdk/model";
import {
  configureSubjectRecordAccess,
  createService,
} from "../../../../../bootstrap";
import { RequestCustomerWorkChat } from "@sps/rbac/models/subject/backend/app/middlewares";
import { Handler as DeleteChat } from "../../../../../controller/startup/social-module/profile/find-by-id/chat/find-by-id/delete";
import { Handler } from "../../../../../controller/startup/social-module/profile/find-by-id/chat/find-by-id/message/find";
import { Service as ChatActions } from "../../../../startup/social-module/chat/actions";
import { Service as Activity } from "../../../../startup/social-module/chat/activity";
import { Service as Attachments } from "../../../../startup/social-module/chat/attachments";
import { Service as History } from "../../../../startup/social-module/chat/history";
import { Service as Membership } from "../../../../startup/social-module/chat/membership";
import { Service as Grants } from "../../../../startup/social-module/chat/grants";
import { route as chatRoute } from "@sps/social/models/chat/sdk/model";
import { route as messageRoute } from "@sps/social/models/message/sdk/model";

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
});

it("updates access to past messages, attachments, previews and receipts across invitations", async () => {
  expect(["localhost", "127.0.0.1", "::1"]).toContain(DATABASE_OPTIONS.host);
  const subject = createService(createAppAssembly());
  registerRecordRoute(chatRoute);
  registerRecordRoute(messageRoute);
  const { social } = subject.modules;
  Object.values(social);
  const membership = new Membership(subject);
  const files = new Attachments(subject);
  const history = new History(subject);
  const activity = new Activity(subject);
  const rollback = new Error("Rollback ordinary chat invitation fixtures");
  await expect(
    getDrizzle({}).transaction((tx) =>
      withConsistencyDatabase(tx, async () => {
        const owner = await subject.create({ data: {} });
        const reader = await subject.create({ data: {} });
        await tx
          .update(Subject)
          .set({ socialThreadReadsSince: new Date(0) })
          .where(eq(Subject.id, reader.id));
        const author = await social.profile.create({
          data: { slug: randomUUID() },
        });
        const guest = await social.profile.create({
          data: { slug: randomUUID() },
        });
        for (const [user, profile] of [
          [owner, author],
          [reader, guest],
        ] as const) {
          await subject.module.subjectsToSocialModuleProfiles.create({
            data: { subjectId: user.id, socialModuleProfileId: profile.id },
          });
        }
        const chat = await subject.chatOwnership.create(owner.id, {
          slug: randomUUID(),
          variant: "default",
        });
        const thread = await social.thread.create({
          data: { slug: randomUUID() },
        });
        const placement = await social.chatsToThreads.create({
          data: { chatId: chat.id, threadId: thread.id },
        });
        await new Grants(subject).newThread(chat.id, thread.id, placement.id);
        await social.profilesToChats.create({
          data: { chatId: chat.id, profileId: author.id },
        });
        const authorScope = {
          subjectId: owner.id,
          profileId: author.id,
          chatId: chat.id,
          threadId: thread.id,
        };
        const scope = {
          ...authorScope,
          subjectId: reader.id,
          profileId: guest.id,
        };
        const invite = (choice: "all" | "future") =>
          membership.invite({
            subjectId: owner.id,
            profileId: guest.id,
            chatId: chat.id,
            history: choice,
          });
        const remove = () => membership.remove(owner.id, chat.id, guest.id);
        const send = async (description: string, createdAt: Date) =>
          (
            await files.create({
              ...authorScope,
              files: [],
              data: { description, createdAt },
            })
          ).message;
        // The display date alone must neither admit an old message nor hide a new one.
        const earlier = await send("Previous secret", new Date("2099-01-01"));
        const old = { ...scope, messageId: earlier.id };
        const first = await invite("future");
        expect(first.variant).toBe("invited");
        await expect(
          subject.isAuthorizedService.canReadRecord(
            reader.id,
            `${chatRoute}/${chat.id}`,
          ),
        ).resolves.toBe(true);
        await expect(
          subject.isAuthorizedService.canReadRecord(
            undefined,
            `${chatRoute}/${chat.id}`,
          ),
        ).resolves.toBe(false);
        await expect(
          subject.isAuthorizedService.canReadRecord(
            reader.id,
            `${messageRoute}/${earlier.id}`,
          ),
        ).resolves.toBe(false);
        const storage = subject.modules.fileStorage.file;
        const file = await storage.privateContent.write({
          variant: "chat-attachment",
          name: "history.txt",
          mimeType: "text/plain",
          bytes: new TextEncoder().encode("History attachment"),
        });
        const attachment = await social.messagesToFileStorageModuleFiles.create(
          {
            data: {
              messageId: earlier.id,
              fileStorageModuleFileId: file.id,
              variant: "chat-attachment",
            },
          },
        );
        const list = new Handler(subject);
        const api = new Hono<{ Variables: { parsedQuery: object } }>().get(
          "/:id/:socialModuleProfileId/:socialModuleChatId/:socialModuleThreadId?",
          (c) => {
            c.set("parsedQuery", {
              populate: c.req.query("populate"),
              limit: 1,
              orderBy: { and: [{ column: "createdAt", method: "asc" }] },
            });
            return list.execute(c, undefined);
          },
        );
        const requestPage = (suffix = "/" + thread.id) =>
          api.request(
            "/" + reader.id + "/" + guest.id + "/" + chat.id + suffix,
          );
        const page = async (suffix = "/" + thread.id) => {
          const response = await requestPage(suffix);
          expect(response.status).toBe(200);
          return ((await response.json()) as { data: { id: string }[] }).data;
        };
        const attachments = () =>
          page("/" + thread.id + "?populate=attachment-index");
        const preview = () =>
          activity.forThreads(reader.id, chat.id, [thread], guest.id);
        const observeAccess = (input: typeof scope) =>
          observeRead(tx, () => subject.chatHistoryRead.chatHistory(input));
        const ordinary = await observeAccess(authorScope);
        const invited = await observeAccess(scope);
        await tx
          .update(Profile)
          .set({ variant: "hidden" })
          .where(eq(Profile.id, guest.id));
        await expect(invited.stale()).resolves.toBe(true);
        await expect(ordinary.stale()).resolves.toBe(false);
        await expect(history.start(scope)).rejects.toThrow("unavailable");
        await tx
          .update(Profile)
          .set({ variant: guest.variant })
          .where(eq(Profile.id, guest.id));
        const joined = await observeAccess(scope);
        await tx
          .update(Profile)
          .set({ deletedAt: new Date() })
          .where(eq(Profile.id, guest.id));
        await expect(joined.stale()).resolves.toBe(true);
        await expect(ordinary.stale()).resolves.toBe(false);
        const inactive = await observeAccess(scope);
        expect(inactive.value).toBeNull();
        await expect(history.start(scope)).rejects.toThrow("unavailable");
        await tx
          .update(Profile)
          .set({ deletedAt: null })
          .where(eq(Profile.id, guest.id));
        await expect(inactive.stale()).resolves.toBe(true);
        await expect(history.start(authorScope)).resolves.toBeUndefined();
        await expect(history.start(scope)).resolves.toEqual(first.createdAt);
        await expect(page()).resolves.toEqual([]);
        await expect(preview()).resolves.toMatchObject([
          { lastMessagePreview: null, unreadCount: 0 },
        ]);
        await expect(files.canRead(reader.id, file.id)).resolves.toBe(false);
        await expect(attachments()).resolves.toEqual([]);
        await expect(
          subject.chatActivityRead.readableMessageProfile(old),
        ).rejects.toThrow("unavailable");
        await expect(
          subject.chatActivityRead.canNotifyUnread(old, {
            cutoff: "2100-01-01",
            profiles: [guest.id],
            support: false,
          }),
        ).resolves.toBe(false);
        const next = await send("New message", new Date("2025-01-01"));
        await expect(
          subject.isAuthorizedService.canReadRecord(
            reader.id,
            `${messageRoute}/${next.id}`,
          ),
        ).resolves.toBe(true);
        await expect(preview()).resolves.toMatchObject([
          { lastMessagePreview: "New message", unreadCount: 1 },
        ]);
        await expect(page()).resolves.toMatchObject([{ id: next.id }]);
        await expect(page("")).resolves.toMatchObject([{ id: next.id }]);
        await expect(
          page("/" + thread.id + "?attachmentMessageId=" + earlier.id),
        ).resolves.toEqual([]);
        await expect(
          history.actions(scope, [
            {
              variant: "default",
              createdAt: new Date("2100-01-01"),
              payload: { message: earlier },
            },
          ] as any),
        ).resolves.toEqual([]);
        expect((await invite("all")).id).toBe(first.id);
        await expect(files.canRead(reader.id, file.id)).resolves.toBe(false);
        const limited = await observeAccess(scope);
        await remove();
        await expect(limited.stale()).resolves.toBe(true);
        await expect(
          subject.isAuthorizedService.canReadRecord(
            reader.id,
            `${chatRoute}/${chat.id}`,
          ),
        ).resolves.toBe(false);
        await expect(
          subject.isAuthorizedService.canReadRecord(
            reader.id,
            `${messageRoute}/${next.id}`,
          ),
        ).resolves.toBe(false);
        const removed = await observeAccess(scope);
        expect(removed.value).toBeNull();
        await expect(history.start(scope)).rejects.toThrow("unavailable");
        const second = await invite("all");
        expect(second.id).not.toBe(first.id);
        await expect(removed.stale()).resolves.toBe(true);
        await expect(history.start(scope)).resolves.toBeUndefined();
        await expect(page()).resolves.toMatchObject([{ id: earlier.id }]);
        await expect(preview()).resolves.toMatchObject([
          { lastMessagePreview: "Previous secret" },
        ]);
        await expect(attachments()).resolves.toMatchObject([
          { id: earlier.id, privateAttachments: [{ id: file.id }] },
        ]);
        await expect(files.canRead(reader.id, file.id)).resolves.toBe(true);
        const roleId = await subject.protectedContent.existingPersonalRoleId(
          reader.id,
        );
        const path = membershipRoute + "/" + second.id;
        const single = await social.chat.delete({ id: chat.id });
        await expect(
          social.message.findById({ id: earlier.id }),
        ).resolves.toMatchObject({
          id: earlier.id,
        });
        expect([401, 403, 404]).toContain((await requestPage()).status);
        await expect(history.start(scope)).rejects.toThrow("unavailable");
        await expect(files.canRead(reader.id, file.id)).resolves.toBe(false);
        await social.chat.restore({
          id: chat.id,
          deletedAt: single.deletedAt!.toISOString(),
        });
        await expect(files.canRead(reader.id, file.id)).resolves.toBe(true);
        const chatRouter = new Hono().delete(
          "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId",
          new RequestCustomerWorkChat(subject.customerWork).init(
            true,
            "delete-chat",
          ),
          (c, next) => new DeleteChat(subject).execute(c, next),
        );
        const deleteChat = (actor: typeof scope) =>
          chatRouter.request(
            `/${actor.subjectId}/social-module/profiles/${actor.profileId}/chats/${actor.chatId}`,
            { method: "DELETE" },
          );
        expect((await deleteChat(scope)).status).toBe(403);
        await expect(page()).resolves.toMatchObject([{ id: earlier.id }]);
        expect((await deleteChat(authorScope)).status).toBe(200);
        const hidden = await requestPage();
        expect([401, 403, 404]).toContain(hidden.status);
        expect(await hidden.text()).not.toContain("Previous secret");
        await expect(files.canRead(reader.id, file.id)).resolves.toBe(false);
        await expect(
          social.message.findById({ id: earlier.id }),
        ).resolves.toBeFalsy();
        const trash = { deleted: "only" as const };
        await expect(
          social.message.findById({ id: earlier.id, params: trash }),
        ).resolves.toMatchObject({ id: earlier.id });
        await expect(
          social.messagesToFileStorageModuleFiles.findById({
            id: attachment.id,
            params: trash,
          }),
        ).resolves.toMatchObject({ fileStorageModuleFileId: file.id });
        await expect(
          storage.findById({ id: file.id, params: trash }),
        ).resolves.toMatchObject({ id: file.id, deletedAt: expect.any(Date) });
        const [archivedFile] = await tx
          .select({ deletedAt: File.deletedAt })
          .from(File)
          .where(eq(File.id, file.id));
        expect(archivedFile.deletedAt).toBeInstanceOf(Date);
        await expect(
          storage.restore({
            id: file.id,
            deletedAt: archivedFile.deletedAt!.toISOString(),
          }),
        ).rejects.toThrow("Restore the owner");
        const archived = await social.chat.findById({
          id: chat.id,
          params: trash,
        });
        await social.chat.restore({
          id: chat.id,
          deletedAt: archived!.deletedAt!.toISOString(),
        });
        await expect(page()).resolves.toMatchObject([{ id: earlier.id }]);
        await expect(files.canRead(reader.id, file.id)).resolves.toBe(true);
        // A permission on its own cannot unlock history for a former role holder.
        const member = await observeAccess(scope);
        const [grant] = await tx
          .delete(SubjectRole)
          .where(
            and(
              eq(SubjectRole.subjectId, reader.id),
              eq(SubjectRole.roleId, roleId),
            ),
          )
          .returning();
        await expect(member.stale()).resolves.toBe(true);
        const deniedDirectory = await requestPage(
          "/" + thread.id + "?populate=attachment-index",
        );
        expect(deniedDirectory.status).toBe(404);
        await expect(files.canRead(reader.id, file.id)).rejects.toThrow(
          "unavailable",
        );
        await tx.insert(SubjectRole).values(grant);
        await expect(files.canRead(reader.id, file.id)).resolves.toBe(true);
        const full = await observeAccess(scope);
        await subject.protectedContent.setRole(path, ["GET"], roleId, false);
        await expect(full.stale()).resolves.toBe(true);
        await expect(attachments()).resolves.toEqual([]);
        await expect(files.canRead(reader.id, file.id)).resolves.toBe(false);
        await expect(preview()).resolves.toMatchObject([
          { lastMessagePreview: null },
        ]);
        const denied = await observeAccess(scope);
        await subject.protectedContent.setRole(path, ["GET"], roleId, true);
        await expect(denied.stale()).resolves.toBe(true);
        await expect(files.canRead(reader.id, file.id)).resolves.toBe(true);
        await membership.revokeHistory(owner.id, chat.id, second.id);
        await expect(
          subject.isAuthorizedService.canReadRecord(
            reader.id,
            `${messageRoute}/${earlier.id}`,
          ),
        ).resolves.toBe(false);
        await remove();
        await expect(
          subject.protectedContent.hasGrant(reader.id, path, "GET"),
        ).resolves.toBe(false);
        await invite("future");
        await expect(files.canRead(reader.id, file.id)).resolves.toBe(false);
        await expect(page()).resolves.toEqual([]);
        const own = await observeAccess(authorScope);
        await tx
          .delete(SubjectProfile)
          .where(eq(SubjectProfile.subjectId, owner.id));
        await expect(own.stale()).resolves.toBe(true);
        await expect(history.start(authorScope)).rejects.toThrow("unavailable");
        throw rollback;
      }),
    ),
  ).rejects.toBe(rollback);
}, 60000);

/**
 * Given a message and a thread in one chat,
 * when an administrator removes the last placement or the chat through CRUD,
 * only the selected record goes to the trash.
 */
it("keeps messages and threads when an administrator removes a placement or a chat", async () => {
  const { social } = configureSubjectRecordAccess(createAppAssembly()).modules;
  Object.values(social);
  const rollback = new Error("Discard chat placement fixtures");
  await expect(
    getDrizzle({}).transaction((tx) =>
      withConsistencyDatabase(tx, async () => {
        const chat = await social.chat.create({ data: { slug: randomUUID() } });
        const message = await social.message.create({
          data: { description: "Retained" },
        });
        const thread = await social.thread.create({
          data: { slug: randomUUID() },
        });
        const link = await social.chatsToMessages.create({
          data: { chatId: chat.id, messageId: message.id },
        });
        const placement = await social.chatsToThreads.create({
          data: { chatId: chat.id, threadId: thread.id },
        });
        const removed = await social.chatsToMessages.delete({ id: link.id });
        await expect(
          social.message.findById({ id: message.id }),
        ).resolves.toMatchObject({ description: "Retained" });
        await social.chatsToMessages.destroy({
          id: link.id,
          deletedAt: removed.deletedAt!.toISOString(),
          confirm: true,
        });
        const row = await social.chat.delete({ id: chat.id });
        await expect(
          social.chatsToThreads.findById({ id: placement.id }),
        ).resolves.toMatchObject({ id: placement.id, deletedAt: null });
        await expect(
          social.thread.findById({ id: thread.id }),
        ).resolves.toMatchObject({ id: thread.id });
        await social.chat.destroy({
          id: chat.id,
          deletedAt: row.deletedAt!.toISOString(),
          confirm: true,
        });
        await expect(
          social.message.findById({ id: message.id }),
        ).resolves.toMatchObject({ description: "Retained" });
        await expect(
          social.thread.findById({ id: thread.id }),
        ).resolves.toMatchObject({ id: thread.id });
        throw rollback;
      }),
    ),
  ).rejects.toBe(rollback);
}, 60000);

/**
 * Given a conversation button recorded by its domain command,
 * when a child service refuses to delete it,
 * the chat and its placements remain available.
 */
it("rolls back the entire chat deletion when a child refuses removal", async () => {
  const subject = configureSubjectRecordAccess(createAppAssembly());
  const { social } = subject.modules;
  Object.values(social);
  const rollback = new Error("Discard protected action fixtures");
  await expect(
    getDrizzle({}).transaction((tx) =>
      withConsistencyDatabase(tx, async () => {
        const owner = await subject.create({ data: {} });
        const chat = await subject.chatOwnership.create(owner.id, {
          slug: randomUUID(),
        });
        const button = await social.action.recordChatButton(randomUUID(), {});
        const placement = await social.chatsToActions.create({
          data: { chatId: chat.id, actionId: button.id },
        });
        await expect(
          subject.socialChatSettings.deleteChat(chat.id, owner.id),
        ).rejects.toThrow("Use the conversation button");
        await expect(
          social.chat.findById({ id: chat.id }),
        ).resolves.toMatchObject({ id: chat.id });
        await expect(
          social.chatsToActions.findById({ id: placement.id }),
        ).resolves.toMatchObject({ actionId: button.id });
        throw rollback;
      }),
    ),
  ).rejects.toBe(rollback);
}, 60000);

/**
 * Given two chats that share a message and a private cover.
 * When their owner deletes, restores and finally destroys one chat,
 * both chats lose access to the shared records until the operation is restored.
 */
it("archives a shared message and cover without deleting the other chat or author", async () => {
  const subject = configureSubjectRecordAccess(createAppAssembly());
  const { social, fileStorage } = subject.modules;
  Object.values(social);
  registerRecordRoute(
    chatRoute,
    social.chat.repository.configuration?.repository,
  );
  const rollback = new Error("Discard chat lifecycle fixtures");
  await expect(
    getDrizzle({}).transaction((tx) =>
      withConsistencyDatabase(tx, async () => {
        const owner = await subject.create({ data: {} });
        const reader = await subject.create({ data: {} });
        const guest = await social.profile.create({
          data: { slug: randomUUID() },
        });
        await subject.module.subjectsToSocialModuleProfiles.create({
          data: { subjectId: reader.id, socialModuleProfileId: guest.id },
        });
        const chat = await subject.chatOwnership.create(owner.id, {
          slug: randomUUID(),
        });
        const other = await subject.chatOwnership.create(owner.id, {
          slug: randomUUID(),
        });
        const member = await new Membership(subject).invite({
          subjectId: owner.id,
          profileId: guest.id,
          chatId: chat.id,
          history: "all",
        });
        const path = membershipRoute + "/" + member.id;
        const grant = () =>
          subject.protectedContent.hasGrant(reader.id, path, "GET");
        await expect(grant()).resolves.toBe(true);
        const cover = await fileStorage.file.privateContent.write({
          variant: "chat-cover",
          name: "shared.png",
          mimeType: "image/png",
          bytes: new Uint8Array([1, 2, 3]),
        });
        const exclusive = await social.message.create({
          data: { description: "Private chat" },
        });
        const shared = await social.message.create({
          data: { description: "Second placement" },
        });
        const thread = await social.thread.create({
          data: { slug: randomUUID() },
        });
        const action = await social.action.create({
          data: { variant: "typing" },
        });
        await social.chatsToThreads.create({
          data: { chatId: chat.id, threadId: thread.id },
        });
        await social.chatsToActions.create({
          data: { chatId: chat.id, actionId: action.id },
        });
        const exclusiveLink = await social.chatsToMessages.create({
          data: { chatId: chat.id, messageId: exclusive.id },
        });
        const author = await social.profilesToMessages.create({
          data: { profileId: guest.id, messageId: exclusive.id },
        });
        await social.profilesToActions.create({
          data: { profileId: guest.id, actionId: action.id },
        });
        await social.threadsToActions.create({
          data: { threadId: thread.id, actionId: action.id },
        });
        const inThread = await social.threadsToMessages.create({
          data: { threadId: thread.id, messageId: exclusive.id },
        });
        await social.threadsToMessages.create({
          data: { threadId: thread.id, messageId: shared.id },
        });
        for (const chatId of [chat.id, other.id]) {
          await social.chatsToFileStorageModuleFiles.create({
            data: {
              chatId,
              fileStorageModuleFileId: cover.id,
              variant: "cover",
            },
          });
          await social.chatsToMessages.create({
            data: { chatId, messageId: shared.id },
          });
        }
        const filter = {
          params: {
            filters: {
              and: [
                {
                  column: "id",
                  method: "inArray" as const,
                  value: [exclusive.id, shared.id],
                },
              ],
            },
          },
        };
        await expect(social.message.count(filter)).resolves.toBe(2);
        const remove = async (id: string) => {
          const row = await subject.socialChatSettings.deleteChat(id, owner.id);
          return {
            id,
            deletedAt: row.deletedAt!.toISOString(),
            confirm: true as const,
          };
        };
        await expect(
          subject.socialChatSettings.deleteChat(chat.id, reader.id),
        ).rejects.toThrow("Only the chat owner");
        expect(await social.message.count(filter)).toBe(2);
        const hidden = await remove(chat.id);
        const trash = { deleted: "only" as const };
        await expect(
          social.chatsToMessages.findById({
            id: exclusiveLink.id,
            params: trash,
          }),
        ).resolves.toMatchObject({ messageId: exclusive.id });
        await expect(
          social.threadsToMessages.findById({ id: inThread.id, params: trash }),
        ).resolves.toMatchObject({ messageId: exclusive.id });
        await expect(
          social.profile.findById({ id: guest.id }),
        ).resolves.toMatchObject({ id: guest.id });
        await expect(
          subject.socialChatSettings.coverContent(other.id),
        ).rejects.toThrow("Chat cover not found");
        await expect(
          social.chat.findById({ id: other.id }),
        ).resolves.toMatchObject({ id: other.id });
        await expect(
          fileStorage.file.findById({ id: cover.id, params: trash }),
        ).resolves.toMatchObject({ id: cover.id, deletedAt: expect.any(Date) });
        await expect(
          subject.socialChatSettings.coverId(chat.id),
        ).resolves.toBeNull();
        await expect(
          social.profilesToChats.findById({ id: member.id }),
        ).resolves.toMatchObject({ id: member.id, deletedAt: null });
        await expect(
          social.thread.findById({ id: thread.id }),
        ).resolves.toBeFalsy();
        await expect(
          social.action.findById({ id: action.id }),
        ).resolves.toBeFalsy();
        await expect(social.message.find(filter)).resolves.toEqual([]);
        await expect(social.message.count(filter)).resolves.toBe(0);
        await social.chat.restore(hidden);
        await expect(
          subject.socialChatSettings.coverContent(other.id),
        ).resolves.toMatchObject({ id: cover.id });
        await expect(grant()).resolves.toBe(true);
        await expect(
          subject.socialChatSettings.coverContent(chat.id),
        ).resolves.toMatchObject({ id: cover.id });
        await expect(
          social.profilesToChats.findById({ id: member.id }),
        ).resolves.toMatchObject({ id: member.id });
        await expect(social.message.count(filter)).resolves.toBe(2);
        await expect(
          social.thread.findById({ id: thread.id }),
        ).resolves.toMatchObject({ id: thread.id });
        await expect(
          social.action.findById({ id: action.id }),
        ).resolves.toMatchObject({ id: action.id });
        await expect(
          social.threadsToMessages.findById({ id: inThread.id }),
        ).resolves.toMatchObject({ messageId: exclusive.id });
        await expect(
          social.profilesToMessages.findById({ id: author.id }),
        ).resolves.toMatchObject({ profileId: guest.id });
        await expect(
          social.message.findById({ id: exclusive.id }),
        ).resolves.toMatchObject({ description: "Private chat" });
        await social.chat.destroy(await remove(chat.id));
        await expect(grant()).resolves.toBe(false);
        await expect(
          social.chat.findById({ id: chat.id, params: trash }),
        ).resolves.toBeFalsy();
        await expect(
          social.profilesToChats.findById({ id: member.id }),
        ).resolves.toBeFalsy();
        await expect(
          social.message.findById({ id: exclusive.id, params: trash }),
        ).resolves.toMatchObject({ description: "Private chat" });
        await expect(
          social.action.findById({ id: action.id, params: trash }),
        ).resolves.toMatchObject({ id: action.id });
        await expect(
          social.thread.findById({ id: thread.id, params: trash }),
        ).resolves.toMatchObject({ id: thread.id });
        await expect(social.message.count(filter)).resolves.toBe(0);
        await expect(
          social.message.findById({ id: shared.id, params: trash }),
        ).resolves.toMatchObject({ id: shared.id });
        await expect(
          fileStorage.file.findById({ id: cover.id, params: trash }),
        ).resolves.toMatchObject({ id: cover.id, deletedAt: expect.any(Date) });
        throw rollback;
      }),
    ),
  ).rejects.toBe(rollback);
}, 60000);

/**
 * Given a retained conversation whose thread has been archived,
 * when a new message arrives after that change,
 * then the old placement survives and the new message stays outside the thread.
 */
it("keeps the existing thread history and rejects a late message after archival", async () => {
  const { social } = configureSubjectRecordAccess(createAppAssembly()).modules;
  const rollback = new Error("Discard archived thread fixtures");
  await expect(
    getDrizzle({}).transaction((tx) =>
      withConsistencyDatabase(tx, async () => {
        const thread = await social.thread.create({
          data: { slug: randomUUID() },
        });
        const old = await social.message.create({
          data: { description: "First message" },
        });
        const late = await social.message.create({
          data: { description: "Late message" },
        });
        const place = (messageId: string) =>
          social.threadsToMessages.append({
            data: { threadId: thread.id, messageId },
          });
        await place(old.id);
        await social.thread.delete({ id: thread.id });
        await expect(place(late.id)).rejects.toThrow(/not found/i);
        const links = await social.threadsToMessages.find({
          params: {
            filters: {
              and: [{ column: "threadId", method: "eq", value: thread.id }],
            },
          },
        });
        expect(links.map((link) => link.messageId)).toEqual([old.id]);
        throw rollback;
      }),
    ),
  ).rejects.toBe(rollback);
});

it("shows a fresh typing indicator when the same participant starts again after stopping", async () => {
  const subject = configureSubjectRecordAccess(createAppAssembly());
  const { social } = subject.modules;
  const actions = new ChatActions(subject);
  const rollback = new Error("Discard typing fixtures");
  await expect(
    getDrizzle({}).transaction((tx) =>
      withConsistencyDatabase(tx, async () => {
        const { id: threadId } = await social.thread.create({
          data: { slug: randomUUID() },
        });
        const { id: chatId } = await social.chat.create({
          data: { slug: randomUUID() },
        });
        const { id: profileId } = await social.profile.create({
          data: { slug: randomUUID() },
        });
        await social.profilesToChats.create({ data: { chatId, profileId } });
        await social.chatsToThreads.create({ data: { chatId, threadId } });
        const sessionId = randomUUID();
        const typing = (active: boolean) =>
          actions.setTyping({ chatId, threadId, profileId, sessionId, active });
        const visible = async () => {
          const links = await social.threadsToActions.find({
            params: {
              filters: {
                and: [{ column: "threadId", method: "eq", value: threadId }],
              },
            },
          });
          const records = await Promise.all(
            links.map((l) => social.action.findById({ id: l.actionId })),
          );
          return records.filter((row) => row?.variant === "typing");
        };
        await typing(true);
        expect(await visible()).toHaveLength(1);
        await typing(false);
        expect(await visible()).toHaveLength(0);
        await typing(true);
        expect(await visible()).toHaveLength(1);
        throw rollback;
      }),
    ),
  ).rejects.toBe(rollback);
});
