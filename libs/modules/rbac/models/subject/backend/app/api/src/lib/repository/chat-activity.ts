import {
  activeRecord,
  consistencyContext,
  trackLinkedIds,
  trackRepositoryRead,
  withConsistencySnapshot,
} from "@sps/shared-backend-api";
import { CONSISTENCY_MAX_DEPENDENCIES } from "@sps/shared-utils";
import { Table } from "@sps/rbac/models/subject/backend/repository/database";
import { INVITED_CHAT_MEMBER_VARIANT } from "@sps/social/relations/profiles-to-chats/sdk/model";
import { Table as SubjectTask } from "@sps/rbac/relations/subjects-to-crm-module-tasks/backend/repository/database";
import { Table as CrmTask } from "@sps/crm/models/task/backend/repository/database";
import { Table as Profile } from "@sps/social/models/profile/backend/repository/database";
import { Table as SubjectProfile } from "@sps/rbac/relations/subjects-to-social-module-profiles/backend/repository/database";
import { Table as Message } from "@sps/social/models/message/backend/repository/database";
import { Table as ProfileChat } from "@sps/social/relations/profiles-to-chats/backend/repository/database";
import { Table as SocialChat } from "@sps/social/models/chat/backend/repository/database";
import { Table as ChatTask } from "@sps/social/relations/chats-to-crm-module-tasks/backend/repository/database";
import { Table as ChatThread } from "@sps/social/relations/chats-to-threads/backend/repository/database";
import { ORDER_SUPPORT_THREAD_VARIANT } from "@sps/social/relations/chats-to-threads/sdk/model";
import { Table as SocialThread } from "@sps/social/models/thread/backend/repository/database";
import { Table as ChatMessage } from "@sps/social/relations/chats-to-messages/backend/repository/database";
import { Table as ThreadMessage } from "@sps/social/relations/threads-to-messages/backend/repository/database";
import { Table as ProfileMessage } from "@sps/social/relations/profiles-to-messages/backend/repository/database";
import { Table as MessageFile } from "@sps/social/relations/messages-to-file-storage-module-files/backend/repository/database";
import {
  and,
  desc,
  eq,
  exists,
  inArray,
  isNull,
  ne,
  notExists,
  notInArray,
  or,
  sql,
} from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { VisibilityQueries } from "./visibility";
import {
  ChatHistoryQueries,
  type ISocialReadScope,
  type ISocialActivityScope,
} from "./chat-history";
interface INotificationRead {
  cutoff: string;
  profiles: string[];
  support: boolean;
  task?: {
    id: string;
    role: "customer" | "active";
    assignmentRevision: number;
  };
}

export class ChatActivityQueries {
  constructor(
    private readonly source: { readonly db: PostgresJsDatabase<any> },
  ) {}
  private get db() {
    return this.source.db;
  }
  private get visibility() {
    return new VisibilityQueries(this.db);
  }
  private get history() {
    return new ChatHistoryQueries(this.source);
  }

  async socialThreadActivity(scope: ISocialActivityScope) {
    if (!scope.chatIds.length || scope.threadIds?.length === 0) {
      return [];
    }

    return withConsistencySnapshot(() => this.readThreadActivity(scope));
  }

  private async trackThreadScope(scope: ISocialActivityScope) {
    const { chatIds, threadIds } = scope;
    const chatFilter = {
      and: [{ column: "chatId", method: "inArray" as const, value: chatIds }],
    };
    await Promise.all([
      this.history.trackHistoryMembers(scope),
      trackRepositoryRead(ChatThread, this.db, chatFilter),
      trackRepositoryRead(ChatMessage, this.db, chatFilter),
      trackRepositoryRead(ChatTask, this.db, chatFilter),
    ]);
    if (threadIds) {
      await trackRepositoryRead(SocialThread, this.db, {
        and: [{ column: "id", method: "inArray", value: threadIds }],
      });
      await trackRepositoryRead(ThreadMessage, this.db, {
        and: [{ column: "threadId", method: "inArray", value: threadIds }],
      });
    } else {
      await trackLinkedIds(
        this.db,
        ChatThread,
        ChatThread.threadId,
        and(isNull(ChatThread.deletedAt), inArray(ChatThread.chatId, chatIds)),
        SocialThread,
      );
    }
    await this.history.trackSupportAccess(scope);
  }

  private async trackThreadActivity(scope: ISocialActivityScope) {
    if (!consistencyContext.getStore()?.complete) return;
    await this.trackThreadScope(scope);
    const { chatIds, threadIds } = scope;
    // Track the parent first, including empty threads. Read only a bounded
    // number of link IDs, without filtering out hidden or unread messages.
    const source = threadIds ? ThreadMessage : ChatMessage;
    const links = await this.db
      .select({ messageId: source.messageId })
      .from(source)
      .where(
        and(
          isNull(source.deletedAt),
          threadIds
            ? inArray(ThreadMessage.threadId, threadIds)
            : inArray(ChatMessage.chatId, chatIds),
        ),
      )
      .limit(CONSISTENCY_MAX_DEPENDENCIES);
    const messageIds = links.map((link) => link.messageId);
    const byMessage = (column: "messageId" | "id") => {
      if (messageIds.length === CONSISTENCY_MAX_DEPENDENCIES) {
        return undefined;
      }
      return {
        and: [{ column, method: "inArray" as const, value: messageIds }],
      };
    };
    const messageFilter = byMessage("messageId");
    await Promise.all([
      trackRepositoryRead(Message, this.db, byMessage("id")),
      trackRepositoryRead(ProfileMessage, this.db, messageFilter),
      trackRepositoryRead(
        threadIds ? MessageFile : ThreadMessage,
        this.db,
        messageFilter,
      ),
    ]);
    // Only the thread preview resolves author profiles. File presence comes
    // directly from MessageFile, regardless of the file's metadata.
    if (!threadIds) return;
    if (!messageFilter) {
      await trackRepositoryRead(Profile, this.db);
    } else if (messageIds.length) {
      await trackLinkedIds(
        this.db,
        ProfileMessage,
        ProfileMessage.profileId,
        and(
          isNull(ProfileMessage.deletedAt),
          inArray(ProfileMessage.messageId, messageIds),
        ),
        Profile,
      );
    }
  }

  private async readThreadActivity(scope: ISocialActivityScope) {
    await this.trackThreadActivity(scope);
    const { subjectId, profileId, chatIds, threadIds } = scope;
    const visibility = await this.visibility.recordVisibility(subjectId);
    const unread = sql`EXISTS (
      SELECT 1 FROM ${SubjectProfile}
      JOIN ${Profile} ON ${activeRecord(Profile)} AND ${Profile.id} = ${SubjectProfile.socialModuleProfileId}
        AND ${Profile.variant} <> 'hidden'
      JOIN ${ProfileChat} ON ${activeRecord(ProfileChat)} AND ${ProfileChat.profileId} = ${SubjectProfile.socialModuleProfileId}
        AND ${ProfileChat.chatId} = ${ChatThread.chatId} AND ${ProfileChat.variant} <> 'hidden'
      WHERE ${activeRecord(SubjectProfile)} AND ${SubjectProfile.subjectId} = ${subjectId} AND ${SubjectProfile.variant} = 'default'
        ${profileId ? sql`AND ${SubjectProfile.socialModuleProfileId} = ${profileId}` : sql``}
        AND NOT EXISTS (
          SELECT 1 FROM ${ProfileMessage}
          WHERE ${activeRecord(ProfileMessage)} AND ${ProfileMessage.messageId} = ${Message.id}
            AND ${ProfileMessage.profileId} = ${SubjectProfile.socialModuleProfileId}
            AND ${ProfileMessage.variant} IN ('default', 'read')
        )
    )`;
    return this.db
      .selectDistinctOn([ChatThread.chatId, ChatThread.threadId], {
        chatId: ChatThread.chatId,
        threadId: ChatThread.threadId,
        lastMessageAt: sql<string>`to_char(${Message.createdAt}, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`,
        ...(threadIds && {
          lastMessagePreview: sql<
            string | null
          >`left(${Message.description}, 240)`,
          lastMessageAuthorId: sql<string | null>`(
            SELECT ${ProfileMessage.profileId} FROM ${ProfileMessage}
            JOIN ${Profile} ON ${activeRecord(Profile)} AND ${Profile.id} = ${ProfileMessage.profileId}
              AND ${Profile.variant} <> 'hidden'
            JOIN ${ProfileChat} ON ${activeRecord(ProfileChat)} AND ${ProfileChat.profileId} = ${ProfileMessage.profileId}
              AND ${ProfileChat.chatId} = ${ChatThread.chatId} AND ${ProfileChat.variant} <> 'hidden'
            WHERE ${activeRecord(ProfileMessage)} AND ${ProfileMessage.messageId} = ${Message.id} AND ${ProfileMessage.variant} = 'default'
            ORDER BY ${ProfileMessage.createdAt}, ${ProfileMessage.id} LIMIT 1
          )`,
          lastMessageHasFiles: sql<boolean>`CASE WHEN ${Message.variant} = 'customer-work' THEN
            coalesce(${Message.metadata}->'customerWorkAttachments'->0, ${Message.metadata}->'customerWorkMedia') IS NOT NULL
            ELSE EXISTS (SELECT 1 FROM ${MessageFile} WHERE ${activeRecord(MessageFile)} AND ${MessageFile.messageId} = ${Message.id}) END`,
        }),
        unreadCount: sql<number>`(count(*) FILTER (WHERE ${unread}
          AND ${Message.createdAt} > ${Table.socialThreadReadsSince}) OVER (PARTITION BY ${ChatThread.chatId}, ${ChatThread.threadId}))::integer`,
      })
      .from(ChatThread)
      .innerJoin(
        SocialChat,
        and(
          activeRecord(SocialChat),
          eq(SocialChat.id, ChatThread.chatId),
          ne(SocialChat.variant, "hidden"),
        ),
      )
      .innerJoin(
        SocialThread,
        and(
          activeRecord(SocialThread),
          eq(SocialThread.id, ChatThread.threadId),
          ne(SocialThread.variant, "hidden"),
        ),
      )
      .innerJoin(
        ThreadMessage,
        and(
          activeRecord(ThreadMessage),
          eq(ThreadMessage.threadId, ChatThread.threadId),
        ),
      )
      .innerJoin(
        Message,
        and(activeRecord(Message), eq(Message.id, ThreadMessage.messageId)),
      )
      .innerJoin(
        ChatMessage,
        and(
          activeRecord(ChatMessage),
          eq(ChatMessage.chatId, ChatThread.chatId),
          eq(ChatMessage.messageId, Message.id),
        ),
      )
      .innerJoin(Table, and(activeRecord(Table), eq(Table.id, subjectId)))
      .where(
        and(
          activeRecord(ChatThread),
          inArray(ChatThread.chatId, chatIds),
          this.history.visibleChatHistory(subjectId, profileId),
          this.history.chatMessageVisibility(subjectId, visibility),
          ne(Message.variant, "hidden"),
          ne(ThreadMessage.variant, "hidden"),
          ne(ChatMessage.variant, "hidden"),
          ne(ChatThread.variant, "hidden"),
          threadIds ? inArray(ChatThread.threadId, threadIds) : undefined,
          this.history.visibleChatThread(subjectId),
        ),
      )
      .orderBy(
        ChatThread.chatId,
        ChatThread.threadId,
        desc(Message.createdAt),
        desc(Message.id),
      );
  }

  private currentNotificationRole(
    subjectId: string,
    authorizedTask: NonNullable<INotificationRead["task"]>,
    cutoff: string,
  ) {
    return exists(
      this.db
        .select({ id: SubjectTask.id })
        .from(SubjectTask)
        .innerJoin(
          CrmTask,
          and(
            activeRecord(CrmTask),
            eq(CrmTask.id, SubjectTask.crmModuleTaskId),
          ),
        )
        .innerJoin(
          ChatTask,
          and(
            activeRecord(ChatTask),
            eq(ChatTask.crmModuleTaskId, CrmTask.id),
            eq(ChatTask.chatId, ProfileChat.chatId),
          ),
        )
        .where(
          and(
            activeRecord(SubjectTask),
            eq(CrmTask.id, authorizedTask.id),
            eq(SubjectTask.subjectId, subjectId),
            eq(SubjectTask.variant, authorizedTask.role),
            authorizedTask.role === "active"
              ? and(
                  ne(CrmTask.status, "closed"),
                  eq(CrmTask.assigneeKind, "human"),
                  eq(
                    CrmTask.assignmentRevision,
                    authorizedTask.assignmentRevision,
                  ),
                  sql`${SubjectTask.updatedAt} <= ${cutoff}::timestamp`,
                  sql`(${CrmTask.assignmentExpiresAt} is null or ${CrmTask.assignmentExpiresAt} > clock_timestamp())`,
                  sql`(${CrmTask.deadlineAt} is null or ${CrmTask.deadlineAt} > clock_timestamp())`,
                )
              : undefined,
          ),
        ),
    );
  }

  private async trackMessageAccess(
    input: Omit<ISocialReadScope, "messageId">,
    messageIds: string[],
    taskId?: string,
  ) {
    if (!consistencyContext.getStore()?.complete) return;
    const { chatId, threadId, subjectId, profileId } = input;
    const scope = {
      subjectId,
      profileId,
      chatIds: [chatId],
      threadIds: [threadId],
    };
    await Promise.all([
      this.trackThreadScope(scope),
      trackRepositoryRead(Message, this.db, {
        and: [{ column: "id", method: "inArray", value: messageIds }],
      }),
      trackRepositoryRead(ProfileMessage, this.db, {
        and: [{ column: "messageId", method: "inArray", value: messageIds }],
      }),
    ]);
    if (taskId) {
      await trackRepositoryRead(SubjectTask, this.db, {
        and: [{ column: "subjectId", method: "eq", value: subjectId }],
      });
      await trackRepositoryRead(CrmTask, this.db, {
        and: [{ column: "id", method: "eq", value: taskId }],
      });
    }
  }

  private readableProfiles(
    {
      subjectId,
      profileId,
      chatId,
      threadId,
      messageId,
    }: Omit<ISocialReadScope, "messageId"> & { messageId: string | string[] },
    visibility: Awaited<ReturnType<VisibilityQueries["recordVisibility"]>>,
    notification?: INotificationRead,
  ) {
    const authorizedTask = notification?.task;
    return this.db
      .select({ profileId: ProfileChat.profileId, messageId: Message.id })
      .from(ProfileChat)
      .innerJoin(
        Profile,
        and(
          activeRecord(Profile),
          eq(Profile.id, ProfileChat.profileId),
          ne(Profile.variant, "hidden"),
        ),
      )
      .innerJoin(
        SubjectProfile,
        and(
          activeRecord(SubjectProfile),
          eq(SubjectProfile.socialModuleProfileId, ProfileChat.profileId),
        ),
      )
      .innerJoin(
        Table,
        and(activeRecord(Table), eq(Table.id, SubjectProfile.subjectId)),
      )
      .innerJoin(
        ChatThread,
        and(
          activeRecord(ChatThread),
          eq(ChatThread.chatId, ProfileChat.chatId),
        ),
      )
      .innerJoin(
        ThreadMessage,
        and(
          activeRecord(ThreadMessage),
          eq(ThreadMessage.threadId, ChatThread.threadId),
        ),
      )
      .innerJoin(
        Message,
        and(activeRecord(Message), eq(Message.id, ThreadMessage.messageId)),
      )
      .innerJoin(
        ChatMessage,
        and(
          activeRecord(ChatMessage),
          eq(ChatMessage.chatId, ProfileChat.chatId),
          eq(ChatMessage.messageId, Message.id),
        ),
      )
      .where(
        and(
          activeRecord(ProfileChat),
          eq(Table.id, subjectId),
          this.history.chatMessageVisibility(subjectId, visibility),
          notification
            ? inArray(SubjectProfile.variant, ["default", "telegram"])
            : eq(SubjectProfile.variant, "default"),
          eq(ProfileChat.chatId, chatId),
          ne(ProfileChat.variant, "hidden"),
          or(
            ne(ProfileChat.variant, INVITED_CHAT_MEMBER_VARIANT),
            sql`${ChatMessage.createdAt} > ${ProfileChat.createdAt}`,
            this.history.includesChatHistory(),
          ),
          profileId ? eq(ProfileChat.profileId, profileId) : undefined,
          eq(ChatThread.threadId, threadId),
          Array.isArray(messageId)
            ? and(
                inArray(Message.id, messageId),
                exists(
                  this.db
                    .select({ id: ProfileMessage.id })
                    .from(ProfileMessage)
                    .where(
                      and(
                        activeRecord(ProfileMessage),
                        eq(ProfileMessage.messageId, Message.id),
                        eq(ProfileMessage.profileId, ProfileChat.profileId),
                        eq(ProfileMessage.variant, "default"),
                      ),
                    ),
                ),
              )
            : eq(Message.id, messageId),
          ne(Message.variant, "hidden"),
          ne(ChatMessage.variant, "hidden"),
          ne(ThreadMessage.variant, "hidden"),
          ne(ChatThread.variant, "hidden"),
          exists(
            this.db
              .select({ id: SocialChat.id })
              .from(SocialChat)
              .where(
                and(
                  activeRecord(SocialChat),
                  eq(SocialChat.id, ProfileChat.chatId),
                  ne(SocialChat.variant, "hidden"),
                ),
              ),
          ),
          exists(
            this.db
              .select({ id: SocialThread.id })
              .from(SocialThread)
              .where(
                and(
                  activeRecord(SocialThread),
                  eq(SocialThread.id, ChatThread.threadId),
                  ne(SocialThread.variant, "hidden"),
                ),
              ),
          ),
          this.history.visibleChatThread(subjectId),
          notification &&
            and(
              notInArray(Table.variant, ["agent", "hidden"]),
              notInArray(Profile.variant, ["artificial-intelligence", "agent"]),
              sql`${ProfileChat.createdAt} <= ${notification.cutoff}::timestamp`,
              sql`${SubjectProfile.createdAt} <= ${notification.cutoff}::timestamp`,
              sql`${Message.createdAt} > ${Table.socialThreadReadsSince}`,
              notExists(
                this.db
                  .select({ id: ProfileMessage.id })
                  .from(ProfileMessage)
                  .where(
                    and(
                      activeRecord(ProfileMessage),
                      eq(ProfileMessage.messageId, Message.id),
                      inArray(ProfileMessage.profileId, notification.profiles),
                      inArray(ProfileMessage.variant, ["default", "read"]),
                    ),
                  ),
              ),
              notification.support
                ? eq(ChatThread.variant, ORDER_SUPPORT_THREAD_VARIANT)
                : undefined,
            ),
          authorizedTask &&
            this.currentNotificationRole(
              subjectId,
              authorizedTask,
              notification.cutoff,
            ),
        ),
      );
  }

  async canNotifyUnread(
    input: ISocialReadScope,
    notification: INotificationRead,
  ) {
    await this.trackMessageAccess(
      input,
      [input.messageId],
      notification.task?.id,
    );
    const visibility = await this.visibility.recordVisibility(input.subjectId);
    const [profile] = await this.readableProfiles(
      input,
      visibility,
      notification,
    ).limit(1);
    return Boolean(profile);
  }

  async authoredThreadMessages(
    input: Omit<ISocialReadScope, "messageId"> & { messageIds: string[] },
  ) {
    if (!input.messageIds.length) return new Set<string>();
    await this.trackMessageAccess(input, input.messageIds);
    const visibility = await this.visibility.recordVisibility(input.subjectId);
    const rows = await this.readableProfiles(
      {
        ...input,
        messageId: input.messageIds,
      },
      visibility,
    );
    return new Set(rows.map(({ messageId }) => messageId));
  }

  async readableMessageProfile(input: ISocialReadScope) {
    await this.trackMessageAccess(input, [input.messageId]);
    const visibility = await this.visibility.recordVisibility(input.subjectId);
    const rows = await this.readableProfiles(input, visibility).for("share");
    const readers = new Set(rows.map(({ profileId }) => profileId));
    if (!rows.length)
      throw new Error(
        "Not Found error. The message is unavailable in this thread",
      );
    if (readers.size !== 1)
      throw new Error("Validation error. Select a reader profile");
    return rows[0].profileId;
  }
}
