import { Table as StoreFunnel } from "@sps/ecommerce/relations/stores-to-crm-module-funnels/backend/repository/database";
import { eq, and } from "drizzle-orm";
import { observeRead } from "../../../../../../../../../../../../../../../tools/testing/consistency-read";
import { randomUUID } from "node:crypto";
import { Hono } from "hono";
import {
  createAppAssembly,
  resourceIdentity,
  scopeDependencyKey,
  withConsistencyDatabase,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { Provider as KvProvider } from "@sps/providers-kv";
import {
  CONSISTENCY_MAX_DEPENDENCIES,
  DATABASE_OPTIONS,
  KV_PROVIDER,
} from "@sps/shared-utils";
import { Table as Funnel } from "@sps/crm/models/funnel/backend/repository/database";
import { Table as Task } from "@sps/crm/models/task/backend/repository/database";
import { Table as FunnelTask } from "@sps/crm/relations/funnels-to-tasks/backend/repository/database";
import { Table as TaskOrder } from "@sps/ecommerce/relations/orders-to-crm-module-tasks/backend/repository/database";
import { Table as Order } from "@sps/ecommerce/models/order/backend/repository/database";
import { Table as Store } from "@sps/ecommerce/models/store/backend/repository/database";
import { Table as Permission } from "@sps/rbac/models/permission/backend/repository/database";
import { Table as RolePermission } from "@sps/rbac/relations/roles-to-permissions/backend/repository/database";
import { Table as SubjectRole } from "@sps/rbac/relations/subjects-to-roles/backend/repository/database";
import { route as messageRoute } from "@sps/social/models/message/sdk/model";
import { route as chatRoute } from "@sps/social/models/chat/sdk/model";
import { Table as Subject } from "@sps/rbac/models/subject/backend/repository/database";
import { Table as SubjectTask } from "@sps/rbac/relations/subjects-to-crm-module-tasks/backend/repository/database";
import { Table as StoreGrant } from "@sps/rbac/relations/subjects-to-ecommerce-module-stores/backend/repository/database";
import { Table as SubjectProfile } from "@sps/rbac/relations/subjects-to-social-module-profiles/backend/repository/database";
import { Table as Chat } from "@sps/social/models/chat/backend/repository/database";
import { Table as ThreadTask } from "@sps/social/relations/threads-to-crm-module-tasks/backend/repository/database";
import { Table as Message } from "@sps/social/models/message/backend/repository/database";
import { Table as Profile } from "@sps/social/models/profile/backend/repository/database";
import { Table as Thread } from "@sps/social/models/thread/backend/repository/database";
import { Table as ChatMessage } from "@sps/social/relations/chats-to-messages/backend/repository/database";
import { Table as ChatThread } from "@sps/social/relations/chats-to-threads/backend/repository/database";

import { Table as ProfileChat } from "@sps/social/relations/profiles-to-chats/backend/repository/database";
import { Table as ProfileMessage } from "@sps/social/relations/profiles-to-messages/backend/repository/database";
import { Table as MessageFile } from "@sps/social/relations/messages-to-file-storage-module-files/backend/repository/database";
import { Table as ThreadMessage } from "@sps/social/relations/threads-to-messages/backend/repository/database";
import { createService } from "../../../../../bootstrap";
import { Handler as MarkReadHandler } from "../../../../../controller/startup/social-module/chat/find-by-id/thread/mark-read";
import { Service } from "../../../../startup/social-module/chat/activity";
import { Service as ChatGrants } from "../../../../startup/social-module/chat/grants";

function activitySubject() {
  return createService(createAppAssembly());
}

let postgres: ReturnType<typeof getPostgresClient> | undefined;

afterAll(async () => {
  if (postgres) {
    await postgres.end();
    resetPostgresClient();
  }
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) {
    kv.client.disconnect();
  }
});

it("excludes private order support from employee unread counts and read receipts", async () => {
  expect(["localhost", "127.0.0.1", "::1"]).toContain(DATABASE_OPTIONS.host);
  postgres = getPostgresClient();
  const db = getDrizzle({});
  const subject = activitySubject();

  const activity = new Service(subject);
  const handler = new MarkReadHandler(subject);
  const route = new Hono().post(
    "/subjects/:id/chats/:socialModuleChatId/threads/:socialModuleThreadId/read",
    (context) => handler.execute(context),
  );
  const rollback = new Error("Rollback order support unread fixtures");
  const prefix = `support-unread-${randomUUID()}`;
  const unreadSince = new Date("2026-01-01T12:00:00.000Z");
  const earlier = new Date("2026-01-01T12:01:00.000Z");
  const later = new Date("2026-01-01T12:02:00.000Z");

  await expect(
    db.transaction((tx) =>
      withConsistencyDatabase(tx, async () => {
        const [buyer, owner, employee] = await tx
          .insert(Subject)
          .values(
            ["buyer", "owner", "employee"].map((label) => ({
              slug: `${prefix}-${label}`,
              socialThreadReadsSince: unreadSince,
            })),
          )
          .returning();
        const [buyerProfile, ownerProfile, employeeProfile] = await tx
          .insert(Profile)
          .values(
            ["buyer", "owner", "employee"].map((label) => ({
              slug: `${prefix}-${label}-profile`,
            })),
          )
          .returning();
        const people = [
          { subjectId: buyer.id, profileId: buyerProfile.id },
          { subjectId: owner.id, profileId: ownerProfile.id },
          { subjectId: employee.id, profileId: employeeProfile.id },
        ];
        const [chat] = await tx
          .insert(Chat)
          .values({ slug: `${prefix}-chat`, variant: "customer-work" })
          .returning();
        await tx.insert(SubjectProfile).values(
          people.map(({ subjectId, profileId }) => ({
            subjectId,
            socialModuleProfileId: profileId,
          })),
        );
        await tx
          .insert(ProfileChat)
          .values(
            people.map(({ profileId }) => ({ chatId: chat.id, profileId })),
          );

        const [store, relatedStore] = await tx
          .insert(Store)
          .values([
            { slug: `${prefix}-store` },
            { slug: `${prefix}-related-store` },
          ])
          .returning();
        await tx.insert(StoreGrant).values([
          {
            ecommerceModuleStoreId: store.id,
            subjectId: owner.id,
            variant: "owner",
          },
          {
            ecommerceModuleStoreId: store.id,
            subjectId: employee.id,
            variant: "crm-worker",
          },
          {
            ecommerceModuleStoreId: relatedStore.id,
            subjectId: employee.id,
            variant: "owner",
          },
        ]);
        const [primary, related] = await tx
          .insert(Funnel)
          .values(
            [store, relatedStore].map(({ id }) => ({
              name: prefix,
              kind: "individual-service" as const,
              definition: { initialStageId: "final" },
              bindings: { formIds: [] },
            })),
          )
          .returning();
        await tx.insert(StoreFunnel).values([
          { storeId: store.id, funnelId: primary.id, slug: prefix },
          { storeId: relatedStore.id, funnelId: related.id, slug: prefix },
        ]);
        const [task] = await tx
          .insert(Task)
          .values({
            stageId: "final",
            status: "closed",
            outcome: "completed",
            openingKey: prefix,
            openingDigest: prefix,
          })
          .returning();
        await tx.insert(FunnelTask).values([
          { taskId: task.id, funnelId: primary.id },
          { taskId: task.id, funnelId: related.id, variant: "related" },
        ]);
        await tx.insert(SubjectTask).values({
          subjectId: buyer.id,
          crmModuleTaskId: task.id,
          variant: "customer",
        });
        const [order] = await tx
          .insert(Order)
          .values({ type: "history", status: "completed" })
          .returning();
        await tx
          .insert(TaskOrder)
          .values({ taskId: task.id, orderId: order.id });
        const [discussion, support] = await tx
          .insert(Thread)
          .values([{ slug: `${prefix}-work` }, { slug: `${prefix}-support` }])
          .returning();
        await tx.insert(ChatThread).values([
          { chatId: chat.id, threadId: discussion.id },
          {
            chatId: chat.id,
            threadId: support.id,
            variant: "order-support",
          },
        ]);
        await tx.insert(ThreadTask).values({
          threadId: discussion.id,
          crmModuleTaskId: task.id,
        });
        const [workMessage, supportMessage] = await tx
          .insert(Message)
          .values([
            { createdAt: earlier, description: "Order history" },
            { createdAt: later, description: "Private support" },
          ])
          .returning();
        await tx.insert(ChatMessage).values(
          [workMessage, supportMessage].map(({ id }) => ({
            chatId: chat.id,
            messageId: id,
          })),
        );
        await tx.insert(ThreadMessage).values([
          { threadId: discussion.id, messageId: workMessage.id },
          { threadId: support.id, messageId: supportMessage.id },
        ]);
        await tx.insert(ProfileMessage).values([
          { profileId: buyerProfile.id, messageId: workMessage.id },
          { profileId: ownerProfile.id, messageId: supportMessage.id },
        ]);

        const grants = new ChatGrants(subject);
        for (const { subjectId } of people) {
          await grants.grantScoped(subjectId, chat.id);
        }

        const buyerOverview = () => activity.forChats(buyer.id, [chat]);
        const beforeSupport = await observeRead(tx, buyerOverview);
        expect(beforeSupport.value).toMatchObject([
          { lastMessageAt: earlier.toISOString(), unreadCount: 0 },
        ]);
        await tx.insert(ThreadTask).values({
          threadId: support.id,
          crmModuleTaskId: task.id,
        });
        expect(await beforeSupport.stale()).toBe(true);
        await expect(buyerOverview()).resolves.toMatchObject([
          { lastMessageAt: later.toISOString(), unreadCount: 1 },
        ]);

        const observeActivity = (threadIds?: string[]) =>
          observeRead(tx, () =>
            subject.chatActivityRead.socialThreadActivity({
              subjectId: employee.id,
              chatIds: [chat.id],
              threadIds,
            }),
          );
        const activityKeys = async (threadIds?: string[]) =>
          (await observeActivity(threadIds)).keys;
        const ordinary = await activityKeys([discussion.id]);
        // Exact authorization tracks the complete Permission and role-link
        // collections. The ordinary thread must still bound its content reads.
        const permissionResources = [Permission, RolePermission].map((table) =>
          resourceIdentity(table),
        );
        const broad = ordinary.filter((key) => key.includes("|*|"));
        expect(broad).toEqual(
          expect.arrayContaining(
            permissionResources.map((resource) => resource + "|*|0"),
          ),
        );
        expect(
          broad.every((key) =>
            permissionResources.some((resource) =>
              key.startsWith(resource + "|*|"),
            ),
          ),
        ).toBe(true);
        expect(ordinary).toContain(
          scopeDependencyKey(
            resourceIdentity(SubjectRole),
            SubjectRole.subjectId.name,
            employee.id,
          ),
        );
        expect(ordinary).toContain(
          scopeDependencyKey(
            resourceIdentity(ThreadTask),
            ThreadTask.threadId.name,
            discussion.id,
          ),
        );
        expect(ordinary).toContain(
          scopeDependencyKey(
            resourceIdentity(Message),
            Message.id.name,
            workMessage.id,
          ),
        );
        expect(ordinary).not.toContain(
          scopeDependencyKey(
            resourceIdentity(Message),
            Message.id.name,
            supportMessage.id,
          ),
        );
        for (const link of [ProfileMessage, MessageFile]) {
          expect(ordinary).toContain(
            scopeDependencyKey(
              resourceIdentity(link),
              link.messageId.name,
              workMessage.id,
            ),
          );
        }
        expect(ordinary).toContain(
          scopeDependencyKey(
            resourceIdentity(Profile),
            Profile.id.name,
            buyerProfile.id,
          ),
        );
        expect(ordinary).toContain(
          scopeDependencyKey(
            resourceIdentity(Thread),
            Thread.id.name,
            discussion.id,
          ),
        );
        expect(ordinary).not.toContain(
          scopeDependencyKey(
            resourceIdentity(Thread),
            Thread.id.name,
            support.id,
          ),
        );
        await tx
          .update(Message)
          .set({ deletedAt: new Date() })
          .where(eq(Message.id, workMessage.id));
        await expect(
          activity.forThreads(employee.id, chat.id, [discussion]),
        ).resolves.toMatchObject([
          { unreadCount: 0, lastMessagePreview: null },
        ]);
        await expect(
          subject.modules.social.profilesToMessages.markRead({
            profileId: employeeProfile.id,
            messageId: workMessage.id,
          }),
        ).rejects.toThrow("The linked record is unavailable");
        expect(await activityKeys([discussion.id])).toContain(
          scopeDependencyKey(
            resourceIdentity(Message),
            Message.id.name,
            workMessage.id,
          ),
        );
        await tx
          .update(Message)
          .set({ deletedAt: null })
          .where(eq(Message.id, workMessage.id));
        const supportKeys = await activityKeys([support.id]);
        expect(supportKeys).toContain(
          scopeDependencyKey(
            resourceIdentity(StoreGrant),
            StoreGrant.subjectId.name,
            employee.id,
          ),
        );
        // The support thread depends on its own task, not activity in other stores.
        const supportRead = await observeRead(tx, () =>
          activity.forThreads(owner.id, chat.id, [support]),
        );
        expect(supportRead.value).toMatchObject([
          { lastMessagePreview: "Private support" },
        ]);
        await tx.insert(Task).values({
          stageId: "final",
          status: "closed",
          outcome: "completed",
          openingKey: prefix + "-unrelated",
          openingDigest: prefix + "-unrelated",
        });
        expect(await supportRead.stale()).toBe(false);
        await tx
          .update(Task)
          .set({ deletedAt: new Date() })
          .where(eq(Task.id, task.id));
        expect(await supportRead.stale()).toBe(true);
        const archived = await observeRead(tx, () =>
          activity.forThreads(owner.id, chat.id, [support]),
        );
        expect(archived.value).toMatchObject([{ lastMessagePreview: null }]);
        await tx
          .update(Task)
          .set({ deletedAt: null })
          .where(eq(Task.id, task.id));
        expect(await archived.stale()).toBe(true);
        await expect(
          activity.forThreads(owner.id, chat.id, [support]),
        ).resolves.toMatchObject([{ lastMessagePreview: "Private support" }]);
        const overview = await activityKeys();
        expect(overview).toContain(
          scopeDependencyKey(
            resourceIdentity(ThreadMessage),
            ThreadMessage.messageId.name,
            workMessage.id,
          ),
        );
        expect(overview).toContain(
          scopeDependencyKey(
            resourceIdentity(ChatMessage),
            ChatMessage.chatId.name,
            chat.id,
          ),
        );
        await expect(
          activity.forThreads(employee.id, chat.id, [discussion, support]),
        ).resolves.toMatchObject([
          {
            id: discussion.id,
            unreadCount: 1,
            lastMessageAt: earlier.toISOString(),
            lastMessagePreview: "Order history",
            lastMessageAuthorId: buyerProfile.id,
            lastMessageHasFiles: false,
          },
          {
            id: support.id,
            unreadCount: 0,
            lastMessageAt: null,
            lastMessagePreview: null,
            lastMessageAuthorId: null,
            lastMessageHasFiles: false,
          },
        ]);

        await expect(
          activity.forChats(employee.id, [chat]),
        ).resolves.toMatchObject([
          { unreadCount: 1, lastMessageAt: earlier.toISOString() },
        ]);
        await expect(
          subject.chatActivityRead.socialThreadActivity({
            subjectId: employee.id,
            chatIds: [chat.id],
            threadIds: [support.id],
          }),
        ).resolves.toEqual([]);
        const receiptScope = {
          subjectId: owner.id,
          profileId: ownerProfile.id,
          chatId: chat.id,
          threadId: support.id,
          messageIds: [supportMessage.id, workMessage.id],
        };
        expect(
          await subject.chatActivityRead.authoredThreadMessages(receiptScope),
        ).toEqual(new Set([supportMessage.id]));
        expect(
          await subject.chatActivityRead.authoredThreadMessages({
            ...receiptScope,
            subjectId: employee.id,
            profileId: employeeProfile.id,
          }),
        ).toEqual(new Set());
        expect(
          await subject.chatActivityRead.authoredThreadMessages({
            ...receiptScope,
            subjectId: buyer.id,
          }),
        ).toEqual(new Set());
        expect(
          await subject.chatActivityRead.authoredThreadMessages({
            ...receiptScope,
            threadId: discussion.id,
          }),
        ).toEqual(new Set());

        const presenceScope = {
          subjectId: owner.id,
          profileId: ownerProfile.id,
          chatId: chat.id,
          threadId: support.id,
        };
        const members =
          await subject.chatHistoryRead.threadPresenceMembers(presenceScope);
        expect(new Set(members.map((member) => member.profileId))).toEqual(
          new Set([buyerProfile.id, ownerProfile.id]),
        );
        await expect(
          subject.chatHistoryRead.threadPresenceMembers({
            ...presenceScope,
            subjectId: employee.id,
            profileId: employeeProfile.id,
          }),
        ).rejects.toThrow("unavailable");
        await expect(
          subject.chatHistoryRead.threadPresenceMembers({
            ...presenceScope,
            profileId: buyerProfile.id,
          }),
        ).rejects.toThrow("unavailable");
        await expect(
          subject.chatHistoryRead.threadPresenceMembers({
            ...presenceScope,
            threadId: randomUUID(),
          }),
        ).rejects.toThrow("unavailable");

        const supportMarker = {
          chatId: chat.id,
          threadId: support.id,
          messageId: supportMessage.id,
        };
        const cutoff = new Date().toISOString();
        const workNotification = () =>
          subject.chatActivityRead.canNotifyUnread(
            {
              subjectId: employee.id,
              chatId: chat.id,
              threadId: discussion.id,
              messageId: workMessage.id,
            },
            { cutoff, profiles: [employeeProfile.id], support: false },
          );
        const supportNotification = (subjectId: string, profileId: string) =>
          subject.chatActivityRead.canNotifyUnread(
            { subjectId, profileId, ...supportMarker },
            { cutoff, profiles: [profileId], support: true },
          );
        await expect(workNotification()).resolves.toBe(true);
        await expect(
          supportNotification(employee.id, employeeProfile.id),
        ).resolves.toBe(false);
        await expect(
          supportNotification(buyer.id, buyerProfile.id),
        ).resolves.toBe(true);
        const markerPath = (subjectId: string, threadId: string) =>
          `/subjects/${subjectId}/chats/${chat.id}/threads/${threadId}/read`;
        const markRead = (
          subjectId: string,
          threadId: string,
          messageId: string,
        ) => {
          const form = new FormData();
          form.set("data", JSON.stringify({ messageId }));
          return route.request(markerPath(subjectId, threadId), {
            method: "POST",
            body: form,
          });
        };
        const denied = await markRead(
          employee.id,
          support.id,
          supportMessage.id,
        );
        expect(denied.status).toBe(404);
        expect(
          await tx
            .select({ id: ProfileMessage.id })
            .from(ProfileMessage)
            .where(
              and(
                eq(ProfileMessage.profileId, employeeProfile.id),
                eq(ProfileMessage.messageId, supportMessage.id),
                eq(ProfileMessage.variant, "read"),
              ),
            ),
        ).toEqual([]);
        const invalid = await route.request(
          markerPath(employee.id, discussion.id),
          {
            method: "POST",
            headers: {
              "content-type": "multipart/form-data; boundary=incomplete",
            },
            body: '--incomplete\r\nContent-Disposition: form-data; name="data"\r\n\r\n{',
          },
        );
        expect(invalid.status).toBe(400);
        await expect(
          activity.forChats(employee.id, [chat]),
        ).resolves.toMatchObject([{ unreadCount: 1 }]);
        const readDiscussion = await markRead(
          employee.id,
          discussion.id,
          workMessage.id,
        );
        expect(readDiscussion.status).toBe(200);
        await expect(readDiscussion.json()).resolves.toMatchObject({
          data: { chatUnreadCount: 0 },
        });
        await expect(workNotification()).resolves.toBe(false);
        await expect(
          activity.forChats(buyer.id, [chat]),
        ).resolves.toMatchObject([
          { unreadCount: 1, lastMessageAt: later.toISOString() },
        ]);
        await expect(
          activity.forChats(owner.id, [chat]),
        ).resolves.toMatchObject([
          { unreadCount: 1, lastMessageAt: later.toISOString() },
        ]);
        const readSupport = await markRead(
          buyer.id,
          support.id,
          supportMessage.id,
        );
        expect(readSupport.status).toBe(200);
        await expect(readSupport.json()).resolves.toMatchObject({
          data: { unreadCount: 0, chatUnreadCount: 0 },
        });
        await expect(
          supportNotification(buyer.id, buyerProfile.id),
        ).resolves.toBe(false);
        await expect(
          activity.markRead({ subjectId: owner.id, ...supportMarker }),
        ).resolves.toMatchObject({ unreadCount: 0, chatUnreadCount: 1 });
        const many = await tx
          .insert(Message)
          .values(
            Array.from({ length: CONSISTENCY_MAX_DEPENDENCIES }, () => ({
              description: "Long discussion",
              createdAt: later,
            })),
          )
          .returning({ id: Message.id });
        await tx
          .insert(ChatMessage)
          .values(many.map(({ id }) => ({ chatId: chat.id, messageId: id })));
        await tx
          .insert(ThreadMessage)
          .values(
            many.map(({ id }) => ({ threadId: discussion.id, messageId: id })),
          );
        await expect(
          activity.forThreads(employee.id, chat.id, [discussion]),
        ).resolves.toMatchObject([
          { unreadCount: many.length, lastMessagePreview: "Long discussion" },
        ]);
        const readTail = await markRead(
          employee.id,
          discussion.id,
          many[many.length - 1].id,
        );
        expect(readTail.status).toBe(200);
        await expect(readTail.json()).resolves.toMatchObject({
          data: {
            unreadCount: many.length - 1,
            chatUnreadCount: many.length - 1,
          },
        });
        const long = await activityKeys([discussion.id]);
        for (const table of [Message, ProfileMessage, MessageFile]) {
          expect(long).toContain(resourceIdentity(table) + "|*|0");
        }
        const employeeScopePath = `/api/rbac/subjects/${employee.id}/social-module/chats/${chat.id}/threads`;
        const employeeRole =
          await subject.protectedContent.existingPersonalRoleId(employee.id);
        await subject.protectedContent.setRole(
          employeeScopePath,
          ["GET"],
          employeeRole,
          false,
        );
        await expect(
          activity.forChats(employee.id, [chat]),
        ).resolves.toMatchObject([{ unreadCount: 0, lastMessageAt: null }]);
        await expect(
          activity.markRead({
            subjectId: employee.id,
            chatId: chat.id,
            threadId: discussion.id,
            messageId: workMessage.id,
          }),
        ).rejects.toThrow("unavailable");
        await expect(
          activity.forChats(owner.id, [chat]),
        ).resolves.toMatchObject([{ lastMessageAt: later.toISOString() }]);
        throw rollback;
      }),
    ),
  ).rejects.toBe(rollback);
});

it("counts exact unread messages independently for each profile", async () => {
  expect(["localhost", "127.0.0.1", "::1"]).toContain(DATABASE_OPTIONS.host);
  postgres = getPostgresClient();
  const db = getDrizzle({});
  const subject = activitySubject();
  const activity = new Service(subject);
  const grants = new ChatGrants(subject);
  const rollback = new Error("Rollback Social unread fixtures");
  const prefix = `unread-${randomUUID()}`;
  const start = new Date("2026-01-01T12:00:00.000Z");

  await expect(
    db.transaction((tx) =>
      withConsistencyDatabase(tx, async () => {
        const [reader, other] = await tx
          .insert(Subject)
          .values([
            { slug: `${prefix}-reader`, socialThreadReadsSince: start },
            { slug: `${prefix}-other`, socialThreadReadsSince: start },
          ])
          .returning();
        const [readerProfile, otherProfile] = await tx
          .insert(Profile)
          .values([
            { slug: `${prefix}-reader-profile` },
            { slug: `${prefix}-other-profile` },
          ])
          .returning();
        await tx.insert(SubjectProfile).values([
          { subjectId: reader.id, socialModuleProfileId: readerProfile.id },
          { subjectId: other.id, socialModuleProfileId: otherProfile.id },
        ]);
        const chat = await subject.chatOwnership.create(reader.id, {
          slug: `${prefix}-chat`,
        });
        await tx.insert(ProfileChat).values([
          { chatId: chat.id, profileId: readerProfile.id },
          { chatId: chat.id, profileId: otherProfile.id },
        ]);
        const [thread, unrelated] = await tx
          .insert(Thread)
          .values([
            { slug: `${prefix}-thread` },
            { slug: `${prefix}-unrelated`, variant: "custom" },
          ])
          .returning();
        const threadLinks = await tx
          .insert(ChatThread)
          .values([
            { chatId: chat.id, threadId: thread.id },
            { chatId: chat.id, threadId: unrelated.id, variant: "custom" },
          ])
          .returning();
        for (const placement of threadLinks) {
          await grants.newThread(chat.id, placement.threadId, placement.id);
        }
        await grants.invite(chat.id, other.id, true);

        async function sendMessage(
          threadId: string,
          profileId: string,
          minute: number,
        ) {
          const createdAt = new Date(start.getTime() + minute * 60_000);
          const [message] = await tx
            .insert(Message)
            .values({ createdAt, description: `Message\n**${minute}**` })
            .returning();
          await tx
            .insert(ChatMessage)
            .values({ chatId: chat.id, messageId: message.id });
          await tx
            .insert(ThreadMessage)
            .values({ threadId, messageId: message.id });
          await tx
            .insert(ProfileMessage)
            .values({ profileId, messageId: message.id });
          await grants.newMessage(chat.id, message.id);
          return message;
        }

        const first = await sendMessage(thread.id, otherProfile.id, 1);
        await sendMessage(thread.id, readerProfile.id, 2);
        const second = await sendMessage(thread.id, otherProfile.id, 3);
        const unrelatedMessage = await sendMessage(
          unrelated.id,
          otherProfile.id,
          4,
        );
        const markRead = (messageId: string) =>
          activity.markRead({
            subjectId: reader.id,
            chatId: chat.id,
            threadId: thread.id,
            messageId,
          });

        await expect(
          activity.forThreads(reader.id, chat.id, [thread, unrelated]),
        ).resolves.toEqual([
          expect.objectContaining({
            id: thread.id,
            unreadCount: 2,
            lastMessageAt: second.createdAt.toISOString(),
            lastMessagePreview: "Message 3",
            lastMessageAuthorId: otherProfile.id,
            lastMessageHasFiles: false,
          }),
          expect.objectContaining({
            id: unrelated.id,
            unreadCount: 1,
            lastMessagePreview: "Message 4",
          }),
        ]);
        await expect(activity.forChats(reader.id, [chat])).resolves.toEqual([
          expect.objectContaining({
            id: chat.id,
            unreadCount: 3,
            lastMessageAt: unrelatedMessage.createdAt.toISOString(),
          }),
        ]);
        await expect(markRead(first.id)).resolves.toEqual({
          threadId: thread.id,
          unreadCount: 1,
          chatUnreadCount: 2,
        });
        await expect(markRead(first.id)).resolves.toEqual({
          threadId: thread.id,
          unreadCount: 1,
          chatUnreadCount: 2,
        });

        const receipts = subject.modules.social.profilesToMessages;
        const receiptRows = () =>
          receipts.find({
            params: {
              filters: {
                and: [
                  {
                    column: "profileId",
                    method: "eq",
                    value: readerProfile.id,
                  },
                  { column: "messageId", method: "eq", value: first.id },
                  { column: "variant", method: "eq", value: "read" },
                ],
              },
            },
          });
        const initial = await receiptRows();
        expect(initial).toHaveLength(1);
        await expect(receipts.delete({ id: initial[0].id })).rejects.toThrow(
          "Use the chat read operation",
        );
        // Simulate an archived system receipt without making it writable through CRUD.
        const archivedAt = new Date();
        await tx
          .update(ProfileMessage)
          .set({ deletedAt: archivedAt })
          .where(eq(ProfileMessage.id, initial[0].id));
        const archived = {
          id: initial[0].id,
          deletedAt: archivedAt.toISOString(),
        };
        await expect(receipts.restore(archived)).rejects.toThrow(
          "Use the chat read operation",
        );
        await expect(
          receipts.destroy({ ...archived, confirm: true }),
        ).rejects.toThrow("Use the chat read operation");
        await expect(
          activity.forThreads(reader.id, chat.id, [thread]),
        ).resolves.toMatchObject([{ unreadCount: 2 }]);
        await expect(markRead(first.id)).resolves.toMatchObject({
          unreadCount: 1,
        });
        await expect(markRead(first.id)).resolves.toMatchObject({
          unreadCount: 1,
        });
        const recorded = await receiptRows();
        expect(recorded).toHaveLength(1);
        expect(recorded[0].id).not.toBe(initial[0].id);
        await expect(
          receipts.findById({ id: initial[0].id, params: { deleted: "only" } }),
        ).resolves.toMatchObject({ id: initial[0].id });

        const newest = await sendMessage(thread.id, otherProfile.id, 5);
        await expect(
          activity.forThreads(reader.id, chat.id, [thread]),
        ).resolves.toEqual([
          expect.objectContaining({
            id: thread.id,
            unreadCount: 2,
            lastMessageAt: newest.createdAt.toISOString(),
          }),
        ]);
        await expect(markRead(second.id)).resolves.toEqual({
          threadId: thread.id,
          unreadCount: 1,
          chatUnreadCount: 2,
        });
        await expect(markRead(first.id)).resolves.toEqual({
          threadId: thread.id,
          unreadCount: 1,
          chatUnreadCount: 2,
        });
        await expect(markRead(unrelatedMessage.id)).rejects.toThrow(
          "message is unavailable in this thread",
        );
        await expect(
          activity.forThreads(other.id, chat.id, [thread]),
        ).resolves.toEqual([
          expect.objectContaining({ id: thread.id, unreadCount: 1 }),
        ]);
        await expect(
          activity.forThreads(reader.id, chat.id, [unrelated]),
        ).resolves.toEqual([
          expect.objectContaining({ id: unrelated.id, unreadCount: 1 }),
        ]);

        const [secondProfile] = await tx
          .insert(Profile)
          .values({ slug: prefix + "-second-profile" })
          .returning();
        await tx.insert(SubjectProfile).values({
          subjectId: reader.id,
          socialModuleProfileId: secondProfile.id,
        });
        await tx
          .insert(ProfileChat)
          .values({ chatId: chat.id, profileId: secondProfile.id });
        const [agentProfile] = await tx
          .insert(Profile)
          .values({
            slug: prefix + "-ai-presence",
            variant: "artificial-intelligence",
          })
          .returning();
        await tx.insert(SubjectProfile).values({
          subjectId: other.id,
          socialModuleProfileId: agentProfile.id,
        });
        await tx
          .insert(ProfileChat)
          .values({ chatId: chat.id, profileId: agentProfile.id });
        const members = await subject.chatHistoryRead.threadPresenceMembers({
          subjectId: reader.id,
          profileId: secondProfile.id,
          chatId: chat.id,
          threadId: thread.id,
        });
        expect(
          members.filter((member) => member.subjectId === reader.id),
        ).toHaveLength(2);
        expect(
          members.some((member) => member.profileId === agentProfile.id),
        ).toBe(false);
        const readAs = (profileId: string, messageId: string) =>
          activity.markRead({
            subjectId: reader.id,
            chatId: chat.id,
            threadId: thread.id,
            profileId,
            messageId,
          });
        await expect(markRead(newest.id)).rejects.toThrow(
          "Select a reader profile",
        );
        await expect(readAs(otherProfile.id, newest.id)).rejects.toThrow(
          "unavailable",
        );
        await expect(
          readAs(secondProfile.id, newest.id),
        ).resolves.toMatchObject({ unreadCount: 3 });
        await expect(
          readAs(secondProfile.id, newest.id),
        ).resolves.toMatchObject({ unreadCount: 3 });
        await expect(
          activity.forThreads(reader.id, chat.id, [thread], readerProfile.id),
        ).resolves.toMatchObject([
          { unreadCount: 1, lastMessageAuthorId: otherProfile.id },
        ]);
        expect(
          await tx
            .select({ profileId: ProfileMessage.profileId })
            .from(ProfileMessage)
            .where(
              and(
                eq(ProfileMessage.variant, "read"),
                eq(ProfileMessage.messageId, newest.id),
              ),
            ),
        ).toEqual([{ profileId: secondProfile.id }]);
        await tx
          .update(Message)
          .set({ variant: "hidden" })
          .where(eq(Message.id, newest.id));
        await expect(readAs(readerProfile.id, newest.id)).rejects.toThrow(
          "unavailable",
        );

        const readerRole =
          await subject.protectedContent.existingPersonalRoleId(reader.id);
        await subject.protectedContent.setRole(
          `${messageRoute}/${second.id}`,
          ["GET"],
          readerRole,
          false,
        );
        await expect(
          activity.forThreads(reader.id, chat.id, [thread], readerProfile.id),
        ).resolves.toMatchObject([
          { lastMessagePreview: "Message 2", unreadCount: 0 },
        ]);
        await expect(readAs(readerProfile.id, second.id)).rejects.toThrow(
          "unavailable",
        );
        await expect(
          activity.forThreads(other.id, chat.id, [thread], otherProfile.id),
        ).resolves.toMatchObject([{ lastMessagePreview: "Message 3" }]);
        await subject.protectedContent.setRole(
          `${chatRoute}/${chat.id}`,
          ["GET"],
          readerRole,
          false,
        );
        await expect(
          activity.forChats(reader.id, [chat]),
        ).resolves.toMatchObject([{ unreadCount: 0, lastMessageAt: null }]);
        await expect(readAs(readerProfile.id, first.id)).rejects.toThrow(
          "unavailable",
        );
        throw rollback;
      }),
    ),
  ).rejects.toBe(rollback);
});
