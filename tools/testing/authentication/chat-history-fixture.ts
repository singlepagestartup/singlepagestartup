import { randomUUID } from "node:crypto";
import { Table as Channel } from "@sps/broadcast/models/channel/backend/repository/database";
import { Table as Delivery } from "@sps/broadcast/models/message/backend/repository/database";
import { Table as ChannelMessage } from "@sps/broadcast/relations/channels-to-messages/backend/repository/database";
import { Table as Attachment } from "@sps/file-storage/models/file/backend/repository/database";
import { Table as Notification } from "@sps/notification/models/notification/backend/repository/database";
import { Table as Permission } from "@sps/rbac/models/permission/backend/repository/database";
import { Table as RolePermission } from "@sps/rbac/relations/roles-to-permissions/backend/repository/database";
import { configureSubjectRecordAccess } from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import { api as rbacModuleSubjectApi } from "@sps/rbac/models/subject/sdk/server";
import {
  createAppAssembly,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { getDrizzle } from "@sps/shared-backend-database-config";
import { RBAC_SECRET_KEY } from "@sps/shared-utils";
import { Table as Chat } from "@sps/social/models/chat/backend/repository/database";
import { Table as Message } from "@sps/social/models/message/backend/repository/database";
import { Table as Thread } from "@sps/social/models/thread/backend/repository/database";
import { Table as ChatMessage } from "@sps/social/relations/chats-to-messages/backend/repository/database";
import { and, eq, inArray, like, or, sql } from "drizzle-orm";

export async function prepareHistoryChat(
  api: string,
  ownerId: string,
  memberId: string,
) {
  const subject = configureSubjectRecordAccess(createAppAssembly());
  const db = getDrizzle({});
  const slug = "history-" + randomUUID();
  const title = "Переписка " + slug.slice(-12);
  const filename = slug + ".txt";
  const { profile } = await subject.socialModuleProfileOwnershipEnsure({
    subjectId: memberId,
  });
  const {
    socialModuleChat: chat,
    socialModuleProfileId,
    socialModuleDefaultThread: thread,
    permissionIds,
  } = await withConsistencyTransaction(db, async () => {
    const created =
      await subject.socialModuleChatLifecycleCreateChatWithDefaultThread({
        subjectId: ownerId,
        data: { slug, title, variant: "default" },
        autoBootstrapProfile: false,
      });
    // The test owner can manage participants in this chat only. Neither
    // account receives a grant for history, messages or private files here.
    const { permission, rolesToPermissions } = subject.module.role.module;
    const permissionIds: string[] = [];
    const roleId = await subject.protectedContent.personalRoleId(ownerId);
    const base =
      "/api/rbac/subjects/" +
      ownerId +
      "/social-module/chats/" +
      created.socialModuleChat.id;
    for (const [method, suffix] of [
      ["GET", "/profiles/search"],
      ["GET", "/agent-subjects/search"],
      ["POST", "/profiles"],
      ["DELETE", "/profiles/" + profile.id],
    ] as const) {
      const row = await permission.create({
        data: { method, path: base + suffix, type: "HTTP" },
      });
      permissionIds.push(row.id);
      await rolesToPermissions.create({
        data: { roleId, permissionId: row.id },
      });
    }
    return { ...created, permissionIds };
  });

  async function cleanup() {
    for (const id of permissionIds) {
      await subject.module.role.module.permission.delete({ id });
    }
    const messages = await db
      .select({ id: ChatMessage.messageId })
      .from(ChatMessage)
      .where(eq(ChatMessage.chatId, chat.id));
    const messageIds = messages.map(({ id }) => id);
    await rbacModuleSubjectApi.socialModuleProfileFindByIdChatFindByIdDelete({
      host: api,
      id: ownerId,
      socialModuleProfileId,
      socialModuleChatId: chat.id,
      options: { headers: { "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY! } },
    });

    // Deleting a conversation retains notification history and stored files.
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
    const uploaded = and(
      eq(Attachment.adminTitle, filename),
      eq(Attachment.variant, "chat-attachment"),
    );
    const files = await db
      .select({ id: Attachment.id, variant: Attachment.variant })
      .from(Attachment)
      .where(uploaded);
    for (const file of files)
      await subject.modules.fileStorage.file.privateContent.delete(file);

    const counts = await Promise.all([
      db.$count(Permission, inArray(Permission.id, permissionIds)),
      db.$count(
        RolePermission,
        inArray(RolePermission.permissionId, permissionIds),
      ),
      db.$count(Chat, eq(Chat.id, chat.id)),
      db.$count(Thread, eq(Thread.id, thread.id)),
      db.$count(Message, inArray(Message.id, messageIds)),
      db.$count(Attachment, uploaded),
    ]);
    if (counts.some(Boolean))
      throw new Error("Chat cleanup left records from this browser run");
  }

  return { title, filename, recipient: profile.slug, cleanup };
}
