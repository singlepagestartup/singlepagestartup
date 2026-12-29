import type { Service as Subject } from "../../index";
import {
  consistencyContext,
  trackLinkedProjection,
  withConsistencySnapshot,
} from "@sps/shared-backend-api";
import { CONSISTENCY_MAX_DEPENDENCIES } from "@sps/shared-utils";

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

import {
  type ISocialReadScope,
  type ISocialActivityScope,
} from "./history-reads";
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

export class Service {
  private readonly sources;
  constructor(protected readonly subject: Subject) {
    this.sources = {
      actor: subject.chatActorProjection("actor_records"),
      subjectTask: subject.module.subjectsToCrmModuleTasks.readProjection(
        "subject_task_records",
      ),
      crmTask: subject.modules.crm.task.readProjection("crm_task_records"),
      profile: subject.modules.social.profile.readProjection("profile_records"),
      subjectProfile:
        subject.module.subjectsToSocialModuleProfiles.readProjection(
          "subject_profile_records",
        ),
      message: subject.modules.social.message.readProjection("message_records"),
      profileChat: subject.modules.social.profilesToChats.readProjection(
        "profile_chat_records",
      ),
      socialChat: subject.modules.social.chat.readProjection(
        "social_chat_records",
      ),
      threadTask: subject.modules.social.threadsToCrmModuleTasks.readProjection(
        "thread_task_records",
      ),
      chatThread: subject.modules.social.chatsToThreads.readProjection(
        "chat_thread_records",
      ),
      socialThread: subject.modules.social.thread.readProjection(
        "social_thread_records",
      ),
      chatMessage: subject.modules.social.chatsToMessages.readProjection(
        "chat_message_records",
      ),
      threadMessage: subject.modules.social.threadsToMessages.readProjection(
        "thread_message_records",
      ),
      profileMessage: subject.modules.social.profilesToMessages.readProjection(
        "profile_message_records",
      ),
      messageFile:
        subject.modules.social.messagesToFileStorageModuleFiles.readProjection(
          "message_file_records",
        ),
    };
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
      this.subject.chatHistoryRead.trackHistoryMembers(scope),
      this.sources.chatThread.track(chatFilter),
      this.sources.chatMessage.track(chatFilter),
    ]);
    // The overview also depends on empty threads. Its chat placement
    // dependency covers new discussions and changes to their variants.
    let ids = threadIds;
    if (!ids) {
      const placements = await this.subject.readQueries
        .selectDistinct({ id: this.sources.chatThread.records.threadId })
        .from(this.sources.chatThread.records)
        .where(
          and(
            isNull(this.sources.chatThread.records.deletedAt),
            inArray(this.sources.chatThread.records.chatId, chatIds),
          ),
        )
        .limit(CONSISTENCY_MAX_DEPENDENCIES);
      if (placements.length < CONSISTENCY_MAX_DEPENDENCIES) {
        ids = placements.map(({ id }) => id);
      }
    }
    await Promise.all([
      this.sources.socialThread.track(
        ids
          ? { and: [{ column: "id", method: "inArray", value: ids }] }
          : undefined,
      ),
      threadIds &&
        this.sources.threadMessage.track({
          and: [{ column: "threadId", method: "inArray", value: threadIds }],
        }),
      this.subject.chatHistoryRead.trackSupportAccess({
        ...scope,
        threadIds: ids,
      }),
    ]);
  }

  private async trackThreadActivity(scope: ISocialActivityScope) {
    if (!consistencyContext.getStore()?.complete) return;
    await this.trackThreadScope(scope);
    const { chatIds, threadIds } = scope;
    // Track the parent first, including empty threads. Read only a bounded
    // number of link IDs, without filtering out hidden or unread messages.
    const source = threadIds
      ? this.sources.threadMessage.records
      : this.sources.chatMessage.records;
    const links = await this.subject.readQueries
      .select({ messageId: source.messageId })
      .from(source)
      .where(
        and(
          isNull(source.deletedAt),
          threadIds
            ? inArray(this.sources.threadMessage.records.threadId, threadIds)
            : inArray(this.sources.chatMessage.records.chatId, chatIds),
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
      this.sources.message.track(byMessage("id")),
      this.sources.profileMessage.track(messageFilter),
      (threadIds ? this.sources.messageFile : this.sources.threadMessage).track(
        messageFilter,
      ),
    ]);
    // Only the thread preview resolves author profiles. File presence comes
    // directly from this.sources.messageFile.records, regardless of the file's metadata.
    if (!threadIds) return;
    if (!messageFilter) {
      await this.sources.profile.track();
    } else if (messageIds.length) {
      await trackLinkedProjection(
        this.subject.readQueries,
        this.sources.profileMessage.records,
        this.sources.profileMessage.records.profileId,
        and(
          isNull(this.sources.profileMessage.records.deletedAt),
          inArray(this.sources.profileMessage.records.messageId, messageIds),
        ),
        this.sources.profile,
      );
    }
  }

  private async readThreadActivity(scope: ISocialActivityScope) {
    await this.trackThreadActivity(scope);
    const { subjectId, profileId, chatIds, threadIds } = scope;
    const visibility =
      await this.subject.permissionVisibility.recordVisibility(subjectId);
    const unread = sql`EXISTS (
      SELECT 1 FROM ${this.sources.subjectProfile.records}
      JOIN ${this.sources.profile.records} ON ${this.sources.profile.records.id} = ${this.sources.subjectProfile.records.socialModuleProfileId}
        AND ${this.sources.profile.records.variant} <> 'hidden'
      JOIN ${this.sources.profileChat.records} ON ${this.sources.profileChat.records.profileId} = ${this.sources.subjectProfile.records.socialModuleProfileId}
        AND ${this.sources.profileChat.records.chatId} = ${this.sources.chatThread.records.chatId} AND ${this.sources.profileChat.records.variant} <> 'hidden'
      WHERE ${this.sources.subjectProfile.records.subjectId} = ${subjectId} AND ${this.sources.subjectProfile.records.variant} = 'default'
        ${profileId ? sql`AND ${this.sources.subjectProfile.records.socialModuleProfileId} = ${profileId}` : sql``}
        AND NOT EXISTS (
          SELECT 1 FROM ${this.sources.profileMessage.records}
          WHERE ${this.sources.profileMessage.records.messageId} = ${this.sources.message.records.id}
            AND ${this.sources.profileMessage.records.profileId} = ${this.sources.subjectProfile.records.socialModuleProfileId}
            AND ${this.sources.profileMessage.records.variant} IN ('default', 'read')
        )
    )`;
    return this.subject.readQueries
      .selectDistinctOn(
        [
          this.sources.chatThread.records.chatId,
          this.sources.chatThread.records.threadId,
        ],
        {
          chatId: this.sources.chatThread.records.chatId,
          threadId: this.sources.chatThread.records.threadId,
          lastMessageAt: sql<string>`to_char(${this.sources.message.records.createdAt}, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`,
          ...(threadIds && {
            lastMessagePreview: sql<
              string | null
            >`left(${this.sources.message.records.description}, 240)`,
            lastMessageAuthorId: sql<string | null>`(
            SELECT ${this.sources.profileMessage.records.profileId} FROM ${this.sources.profileMessage.records}
            JOIN ${this.sources.profile.records} ON ${this.sources.profile.records.id} = ${this.sources.profileMessage.records.profileId}
              AND ${this.sources.profile.records.variant} <> 'hidden'
            JOIN ${this.sources.profileChat.records} ON ${this.sources.profileChat.records.profileId} = ${this.sources.profileMessage.records.profileId}
              AND ${this.sources.profileChat.records.chatId} = ${this.sources.chatThread.records.chatId} AND ${this.sources.profileChat.records.variant} <> 'hidden'
            WHERE ${this.sources.profileMessage.records.messageId} = ${this.sources.message.records.id} AND ${this.sources.profileMessage.records.variant} = 'default'
            ORDER BY ${this.sources.profileMessage.records.createdAt}, ${this.sources.profileMessage.records.id} LIMIT 1
          )`,
            lastMessageHasFiles: sql<boolean>`CASE WHEN ${this.sources.message.records.variant} = 'customer-work' THEN
            coalesce(${this.sources.message.records.metadata}->'customerWorkAttachments'->0, ${this.sources.message.records.metadata}->'customerWorkMedia') IS NOT NULL
            ELSE EXISTS (SELECT 1 FROM ${this.sources.messageFile.records} WHERE ${this.sources.messageFile.records.messageId} = ${this.sources.message.records.id}) END`,
          }),
          unreadCount: sql<number>`(count(*) FILTER (WHERE ${unread}
          AND ${this.sources.message.records.createdAt} > ${this.sources.actor.records.socialThreadReadsSince}) OVER (PARTITION BY ${this.sources.chatThread.records.chatId}, ${this.sources.chatThread.records.threadId}))::integer`,
        },
      )
      .from(this.sources.chatThread.records)
      .innerJoin(
        this.sources.socialChat.records,
        and(
          eq(
            this.sources.socialChat.records.id,
            this.sources.chatThread.records.chatId,
          ),
          ne(this.sources.socialChat.records.variant, "hidden"),
        ),
      )
      .innerJoin(
        this.sources.socialThread.records,
        and(
          eq(
            this.sources.socialThread.records.id,
            this.sources.chatThread.records.threadId,
          ),
          ne(this.sources.socialThread.records.variant, "hidden"),
        ),
      )
      .innerJoin(
        this.sources.threadMessage.records,
        and(
          eq(
            this.sources.threadMessage.records.threadId,
            this.sources.chatThread.records.threadId,
          ),
        ),
      )
      .innerJoin(
        this.sources.message.records,
        and(
          eq(
            this.sources.message.records.id,
            this.sources.threadMessage.records.messageId,
          ),
        ),
      )
      .innerJoin(
        this.sources.chatMessage.records,
        and(
          eq(
            this.sources.chatMessage.records.chatId,
            this.sources.chatThread.records.chatId,
          ),
          eq(
            this.sources.chatMessage.records.messageId,
            this.sources.message.records.id,
          ),
        ),
      )
      .innerJoin(
        this.sources.actor.records,
        and(eq(this.sources.actor.records.id, subjectId)),
      )
      .where(
        and(
          inArray(this.sources.chatThread.records.chatId, chatIds),
          this.subject.chatHistoryRead.visibleChatHistory(subjectId, profileId),
          this.subject.chatHistoryRead.chatMessageVisibility(
            subjectId,
            visibility,
          ),
          ne(this.sources.message.records.variant, "hidden"),
          ne(this.sources.threadMessage.records.variant, "hidden"),
          ne(this.sources.chatMessage.records.variant, "hidden"),
          ne(this.sources.chatThread.records.variant, "hidden"),
          threadIds
            ? inArray(this.sources.chatThread.records.threadId, threadIds)
            : undefined,
          this.subject.chatHistoryRead.visibleChatThread(subjectId),
        ),
      )
      .orderBy(
        this.sources.chatThread.records.chatId,
        this.sources.chatThread.records.threadId,
        desc(this.sources.message.records.createdAt),
        desc(this.sources.message.records.id),
      );
  }

  private currentNotificationRole(
    subjectId: string,
    authorizedTask: NonNullable<INotificationRead["task"]>,
    cutoff: string,
  ) {
    return exists(
      this.subject.readQueries
        .select({ id: this.sources.subjectTask.records.id })
        .from(this.sources.subjectTask.records)
        .innerJoin(
          this.sources.crmTask.records,
          and(
            eq(
              this.sources.crmTask.records.id,
              this.sources.subjectTask.records.crmModuleTaskId,
            ),
          ),
        )
        .innerJoin(
          this.sources.threadTask.records,
          and(
            eq(
              this.sources.threadTask.records.crmModuleTaskId,
              this.sources.crmTask.records.id,
            ),
            eq(
              this.sources.threadTask.records.threadId,
              this.sources.chatThread.records.threadId,
            ),
          ),
        )
        .where(
          and(
            eq(this.sources.crmTask.records.id, authorizedTask.id),
            eq(this.sources.subjectTask.records.subjectId, subjectId),
            eq(this.sources.subjectTask.records.variant, authorizedTask.role),
            authorizedTask.role === "active"
              ? and(
                  ne(this.sources.crmTask.records.status, "closed"),
                  eq(this.sources.crmTask.records.assigneeKind, "human"),
                  eq(
                    this.sources.crmTask.records.assignmentRevision,
                    authorizedTask.assignmentRevision,
                  ),
                  sql`${this.sources.subjectTask.records.updatedAt} <= ${cutoff}::timestamp`,
                  sql`(${this.sources.crmTask.records.assignmentExpiresAt} is null or ${this.sources.crmTask.records.assignmentExpiresAt} > clock_timestamp())`,
                  sql`(${this.sources.crmTask.records.deadlineAt} is null or ${this.sources.crmTask.records.deadlineAt} > clock_timestamp())`,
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
      this.sources.threadTask.track({
        and: [{ column: "threadId", method: "eq", value: threadId }],
      }),
      this.sources.message.track({
        and: [{ column: "id", method: "inArray", value: messageIds }],
      }),
      this.sources.profileMessage.track({
        and: [{ column: "messageId", method: "inArray", value: messageIds }],
      }),
    ]);
    if (taskId) {
      await this.sources.subjectTask.track({
        and: [{ column: "subjectId", method: "eq", value: subjectId }],
      });
      await this.sources.crmTask.track({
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
    visibility: Awaited<
      ReturnType<Subject["permissionVisibility"]["recordVisibility"]>
    >,
    notification?: INotificationRead,
  ) {
    const authorizedTask = notification?.task;
    return this.subject.readQueries
      .select({
        profileId: this.sources.profileChat.records.profileId,
        messageId: this.sources.message.records.id,
      })
      .from(this.sources.profileChat.records)
      .innerJoin(
        this.sources.profile.records,
        and(
          eq(
            this.sources.profile.records.id,
            this.sources.profileChat.records.profileId,
          ),
          ne(this.sources.profile.records.variant, "hidden"),
        ),
      )
      .innerJoin(
        this.sources.subjectProfile.records,
        and(
          eq(
            this.sources.subjectProfile.records.socialModuleProfileId,
            this.sources.profileChat.records.profileId,
          ),
        ),
      )
      .innerJoin(
        this.sources.actor.records,
        and(
          eq(
            this.sources.actor.records.id,
            this.sources.subjectProfile.records.subjectId,
          ),
        ),
      )
      .innerJoin(
        this.sources.chatThread.records,
        and(
          eq(
            this.sources.chatThread.records.chatId,
            this.sources.profileChat.records.chatId,
          ),
        ),
      )
      .innerJoin(
        this.sources.threadMessage.records,
        and(
          eq(
            this.sources.threadMessage.records.threadId,
            this.sources.chatThread.records.threadId,
          ),
        ),
      )
      .innerJoin(
        this.sources.message.records,
        and(
          eq(
            this.sources.message.records.id,
            this.sources.threadMessage.records.messageId,
          ),
        ),
      )
      .innerJoin(
        this.sources.chatMessage.records,
        and(
          eq(
            this.sources.chatMessage.records.chatId,
            this.sources.profileChat.records.chatId,
          ),
          eq(
            this.sources.chatMessage.records.messageId,
            this.sources.message.records.id,
          ),
        ),
      )
      .where(
        and(
          eq(this.sources.actor.records.id, subjectId),
          this.subject.chatHistoryRead.chatMessageVisibility(
            subjectId,
            visibility,
          ),
          notification
            ? inArray(this.sources.subjectProfile.records.variant, [
                "default",
                "telegram",
              ])
            : eq(this.sources.subjectProfile.records.variant, "default"),
          eq(this.sources.profileChat.records.chatId, chatId),
          ne(this.sources.profileChat.records.variant, "hidden"),
          or(
            ne(this.sources.profileChat.records.variant, "invited"),
            sql`${this.sources.chatMessage.records.createdAt} > ${this.sources.profileChat.records.createdAt}`,
            this.subject.chatHistoryRead.includesChatHistory(),
          ),
          profileId
            ? eq(this.sources.profileChat.records.profileId, profileId)
            : undefined,
          eq(this.sources.chatThread.records.threadId, threadId),
          Array.isArray(messageId)
            ? and(
                inArray(this.sources.message.records.id, messageId),
                exists(
                  this.subject.readQueries
                    .select({ id: this.sources.profileMessage.records.id })
                    .from(this.sources.profileMessage.records)
                    .where(
                      and(
                        eq(
                          this.sources.profileMessage.records.messageId,
                          this.sources.message.records.id,
                        ),
                        eq(
                          this.sources.profileMessage.records.profileId,
                          this.sources.profileChat.records.profileId,
                        ),
                        eq(
                          this.sources.profileMessage.records.variant,
                          "default",
                        ),
                      ),
                    ),
                ),
              )
            : eq(this.sources.message.records.id, messageId),
          ne(this.sources.message.records.variant, "hidden"),
          ne(this.sources.chatMessage.records.variant, "hidden"),
          ne(this.sources.threadMessage.records.variant, "hidden"),
          ne(this.sources.chatThread.records.variant, "hidden"),
          exists(
            this.subject.readQueries
              .select({ id: this.sources.socialChat.records.id })
              .from(this.sources.socialChat.records)
              .where(
                and(
                  eq(
                    this.sources.socialChat.records.id,
                    this.sources.profileChat.records.chatId,
                  ),
                  ne(this.sources.socialChat.records.variant, "hidden"),
                ),
              ),
          ),
          exists(
            this.subject.readQueries
              .select({ id: this.sources.socialThread.records.id })
              .from(this.sources.socialThread.records)
              .where(
                and(
                  eq(
                    this.sources.socialThread.records.id,
                    this.sources.chatThread.records.threadId,
                  ),
                  ne(this.sources.socialThread.records.variant, "hidden"),
                ),
              ),
          ),
          this.subject.chatHistoryRead.visibleChatThread(subjectId),
          notification &&
            and(
              notInArray(this.sources.actor.records.variant, [
                "agent",
                "hidden",
              ]),
              notInArray(this.sources.profile.records.variant, [
                "artificial-intelligence",
                "agent",
              ]),
              sql`${this.sources.profileChat.records.createdAt} <= ${notification.cutoff}::timestamp`,
              sql`${this.sources.subjectProfile.records.createdAt} <= ${notification.cutoff}::timestamp`,
              sql`${this.sources.message.records.createdAt} > ${this.sources.actor.records.socialThreadReadsSince}`,
              notExists(
                this.subject.readQueries
                  .select({ id: this.sources.profileMessage.records.id })
                  .from(this.sources.profileMessage.records)
                  .where(
                    and(
                      eq(
                        this.sources.profileMessage.records.messageId,
                        this.sources.message.records.id,
                      ),
                      inArray(
                        this.sources.profileMessage.records.profileId,
                        notification.profiles,
                      ),
                      inArray(this.sources.profileMessage.records.variant, [
                        "default",
                        "read",
                      ]),
                    ),
                  ),
              ),
              notification.support
                ? eq(this.sources.chatThread.records.variant, "order-support")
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
    const visibility = await this.subject.permissionVisibility.recordVisibility(
      input.subjectId,
    );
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
    const visibility = await this.subject.permissionVisibility.recordVisibility(
      input.subjectId,
    );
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
    const visibility = await this.subject.permissionVisibility.recordVisibility(
      input.subjectId,
    );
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
