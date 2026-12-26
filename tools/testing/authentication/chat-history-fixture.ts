import { randomUUID } from "node:crypto";
import { Table as Channel } from "@sps/broadcast/models/channel/backend/repository/database";
import { Table as Delivery } from "@sps/broadcast/models/message/backend/repository/database";
import { Table as ChannelMessage } from "@sps/broadcast/relations/channels-to-messages/backend/repository/database";
import { Table as Attachment } from "@sps/file-storage/models/file/backend/repository/database";
import { Table as Notification } from "@sps/notification/models/notification/backend/repository/database";
import { Table as Permission } from "@sps/rbac/models/permission/backend/repository/database";
import { Table as RolePermission } from "@sps/rbac/relations/roles-to-permissions/backend/repository/database";
import { configureSubjectRecordAccess } from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import {
  consistencyContext,
  createAppAssembly,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { getDrizzle } from "@sps/shared-backend-database-config";
import { Table as Action } from "@sps/social/models/action/backend/repository/database";
import { Table as ChatAction } from "@sps/social/relations/chats-to-actions/backend/repository/database";
import { Table as ChatMessage } from "@sps/social/relations/chats-to-messages/backend/repository/database";
import { and, eq, gte, inArray, isNotNull, like, or, sql } from "drizzle-orm";
import { cleanPrivateFiles } from "./cleanup";
import { purgeFixtureRecord } from "../browser-cleanup";

export async function prepareHistoryChat(ownerId: string, memberId: string) {
  const subject = configureSubjectRecordAccess(createAppAssembly());
  const db: ReturnType<typeof getDrizzle> =
    consistencyContext.getStore()?.database ?? getDrizzle({});
  const slug = "history-" + randomUUID();
  const title = "Переписка " + slug.slice(-12);
  const filename = slug + ".txt";
  const uploaded = and(
    eq(Attachment.adminTitle, filename),
    eq(Attachment.variant, "chat-attachment"),
  );
  const { profile } = await subject.socialModuleProfileOwnershipEnsure({
    subjectId: memberId,
  });
  const {
    socialModuleChat: chat,
    socialModuleDefaultThread: thread,
    permissionIds,
  } = await withConsistencyTransaction(db, async () => {
    const created =
      await subject.socialModuleChatLifecycleCreateChatWithDefaultThread({
        subjectId: ownerId,
        data: { slug, title, variant: "default" },
        autoBootstrapProfile: false,
      });
    // Only this chat can be managed and deleted by the test owner. Neither
    // account receives a grant for history, messages or private files here.
    const { permission, rolesToPermissions } = subject.module.role.module;
    const permissionIds: string[] = [];
    const roleId = await subject.protectedContent.personalRoleId(ownerId);
    const base =
      "/api/rbac/subjects/" +
      ownerId +
      "/social-module/chats/" +
      created.socialModuleChat.id;
    const chatPath = `/api/rbac/subjects/${ownerId}/social-module/profiles/${created.socialModuleProfileId}/chats/${created.socialModuleChat.id}`;
    for (const [method, path] of [
      ["GET", base + "/profiles/search"],
      ["GET", base + "/agent-subjects/search"],
      ["POST", base + "/profiles"],
      ["DELETE", base + "/profiles/" + profile.id],
      ["DELETE", chatPath],
    ] as const) {
      const row = await permission.create({
        data: { method, path, type: "HTTP" },
      });
      permissionIds.push(row.id);
      await rolesToPermissions.create({
        data: { roleId, permissionId: row.id },
      });
    }
    return { ...created, permissionIds };
  });

  function chatMessages() {
    return db
      .select({ id: ChatMessage.messageId })
      .from(ChatMessage)
      .where(eq(ChatMessage.chatId, chat.id));
  }

  async function cleanup() {
    const messageIds = (await chatMessages()).map(({ id }) => id);
    // Teardown must also work if the browser stopped before confirmation.
    await withConsistencyTransaction(db, async () => {
      for (const id of permissionIds)
        await purgeFixtureRecord(subject.module.role.module.permission, id);
      const social = subject.modules.social;
      // Include expired typing indicators already in the trash.
      const typing = await db
        .select({ id: Action.id })
        .from(ChatAction)
        .innerJoin(Action, eq(Action.id, ChatAction.actionId))
        .where(
          and(
            eq(ChatAction.chatId, chat.id),
            eq(Action.variant, "typing"),
            gte(Action.createdAt, chat.createdAt),
          ),
        );
      for (const { id } of typing) await purgeFixtureRecord(social.action, id);
      for (const id of messageIds) await purgeFixtureRecord(social.message, id);
      await purgeFixtureRecord(social.thread, thread.id);
      await purgeFixtureRecord(social.chat, chat.id);
    });

    // The test also owns notification history and the bytes of its archived file.
    const notices = await db
      .delete(Notification)
      .where(
        or(
          eq(sql<string>`${Notification.data}->>'chatId'`, chat.id),
          like(
            sql<string>`${Notification.data}->>'url'`,
            "%/social/chats/" + chat.id + "/threads/%",
          ),
        ),
      )
      .returning({ id: Notification.id });
    const deliveries = db
      .select({ id: ChannelMessage.messageId })
      .from(ChannelMessage)
      .innerJoin(Channel, eq(Channel.id, ChannelMessage.channelId))
      .where(
        or(
          and(
            eq(Channel.slug, "notification-delivery"),
            inArray(
              ChannelMessage.deliveryKey,
              notices.map(({ id }) => id),
            ),
          ),
          and(
            eq(Channel.slug, "rbac-social-message-delivery"),
            inArray(ChannelMessage.deliveryKey, messageIds),
          ),
        ),
      );
    await db.delete(Delivery).where(inArray(Delivery.id, deliveries));
    const files = await db
      .select({ id: Attachment.id, variant: Attachment.variant })
      .from(Attachment)
      .where(uploaded);
    await cleanPrivateFiles(subject, files);

    const counts = await Promise.all([
      db.$count(Permission, inArray(Permission.id, permissionIds)),
      db.$count(
        RolePermission,
        inArray(RolePermission.permissionId, permissionIds),
      ),
      db.$count(Attachment, uploaded),
    ]);
    if (counts.some(Boolean))
      throw new Error("Chat cleanup left records from this browser run");
  }

  async function archived() {
    const params = { deleted: "only" as const };
    const social = subject.modules.social;
    const links = await chatMessages();
    const [conversation, discussion, attachments, ...entries] =
      await Promise.all([
        social.chat.findById({ id: chat.id, params }),
        social.thread.findById({ id: thread.id, params }),
        db.$count(Attachment, and(uploaded, isNotNull(Attachment.deletedAt))),
        ...links.map(({ id }) => social.message.findById({ id, params })),
      ]);
    return {
      chat: !!conversation,
      thread: !!discussion,
      messages: entries.filter(Boolean).length,
      attachments,
    };
  }
  return { title, filename, recipient: profile.slug, archived, cleanup };
}
