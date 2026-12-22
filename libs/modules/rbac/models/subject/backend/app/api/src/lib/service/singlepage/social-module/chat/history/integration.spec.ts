/**
 * BDD Suite: Chat history after an invitation.
 * Given: a chat invitation that limits a participant to future messages.
 * When: the new participant reads the chat or requests an earlier attachment.
 * Then: prior messages and their files remain hidden until a new invitation grants full history.
 */
import { randomUUID } from "node:crypto";
import { Hono } from "hono";
import { and, eq, sql } from "drizzle-orm";
import { Table as Subject } from "@sps/rbac/models/subject/backend/repository/database";
import { Table as SubjectRole } from "@sps/rbac/relations/subjects-to-roles/backend/repository/database";
import { Table as SubjectProfile } from "@sps/rbac/relations/subjects-to-social-module-profiles/backend/repository/database";
import {
  consistencyContext,
  createAppAssembly,
  withConsistencyDatabase,
  registerRecordRoute,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { ConsistencyStore } from "@sps/providers-db";
import { Provider as KvProvider } from "@sps/providers-kv";
import { DATABASE_OPTIONS, KV_PROVIDER } from "@sps/shared-utils";
import { Table as File } from "@sps/file-storage/models/file/backend/repository/database";
import { Table as Profile } from "@sps/social/models/profile/backend/repository/database";
import { route as membershipRoute } from "@sps/social/relations/profiles-to-chats/sdk/model";
import { createService } from "../../../../../bootstrap";
import { Handler } from "../../../../../controller/startup/social-module/profile/find-by-id/chat/find-by-id/message/find";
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
        const [file] = await tx
          .insert(File)
          .values({
            file: "private:" + randomUUID(),
            slug: randomUUID(),
            adminTitle: "history.txt",
            variant: "chat-attachment",
            privateDigest: "a".repeat(64),
            mimeType: "text/plain",
          })
          .returning();
        await social.messagesToFileStorageModuleFiles.create({
          data: {
            messageId: earlier.id,
            fileStorageModuleFileId: file.id,
            variant: "chat-attachment",
          },
        });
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
          api.request("/" + reader.id + "/" + guest.id + "/" + chat.id + suffix);
        const page = async (suffix = "/" + thread.id) => {
          const response = await requestPage(suffix);
          expect(response.status).toBe(200);
          return ((await response.json()) as { data: { id: string }[] }).data;
        };
        const attachments = () =>
          page("/" + thread.id + "?populate=attachment-index");
        const preview = () =>
          activity.forThreads(reader.id, chat.id, [thread], guest.id);
        // A request can reuse a previous result only while its read versions
        // are current. Compare in the same transaction so the whole test rolls
        // back, including changes to profile visibility and permissions.
        const store = new ConsistencyStore();
        const observeAccess = async (input: typeof scope) => {
          const context = {
            database: tx,
            complete: true,
            resources: new Set<string>(),
            dependencies: new Map<string, string>(),
            isCovered: (name: string) => store.covered(name),
          };
          const access = await consistencyContext.run(context, () =>
            subject.repository.chatHistory(input),
          );
          expect(context.complete).toBe(true);
          const versions = JSON.stringify(
            Object.fromEntries(context.dependencies),
          );
          async function stale() {
            const [result] = await tx.execute(sql`
              SELECT EXISTS (
                SELECT 1 FROM jsonb_each_text(${versions}::jsonb) observed
                LEFT JOIN sps_consistency.generation current_version USING (key)
                WHERE observed.value <> coalesce(current_version.version::text, '0')
              ) AS stale
            `);
            return result.stale;
          }
          await expect(stale()).resolves.toBe(false);
          return { access, stale };
        };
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
        await expect(history.start(authorScope)).resolves.toBeUndefined();
        await expect(history.start(scope)).resolves.toEqual(first.createdAt);
        await expect(page()).resolves.toEqual([]);
        await expect(preview()).resolves.toMatchObject([
          { lastMessagePreview: null, unreadCount: 0 },
        ]);
        await expect(files.canRead(reader.id, file.id)).resolves.toBe(false);
        await expect(attachments()).resolves.toEqual([]);
        await expect(
          subject.repository.readableMessageProfile(old),
        ).rejects.toThrow("unavailable");
        await expect(
          subject.repository.canNotifyUnread(old, {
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
        await expect(subject.isAuthorizedService.canReadRecord(reader.id, `${chatRoute}/${chat.id}`)).resolves.toBe(false);
        await expect(subject.isAuthorizedService.canReadRecord(reader.id, `${messageRoute}/${next.id}`)).resolves.toBe(false);
        const removed = await observeAccess(scope);
        expect(removed.access).toBeNull();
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
        const roleId = await subject.protectedContent.existingPersonalRoleId(reader.id);
        const path = membershipRoute + "/" + second.id;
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
        await expect(files.canRead(reader.id, file.id)).rejects.toThrow("unavailable");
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
        await expect(subject.isAuthorizedService.canReadRecord(reader.id, `${messageRoute}/${earlier.id}`)).resolves.toBe(false);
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
});
