import { Table as RecordRole } from "@sps/rbac/models/role/backend/repository/database";
import { Table as RecordPermission } from "@sps/rbac/models/permission/backend/repository/database";
import { Table as RecordRolePermission } from "@sps/rbac/relations/roles-to-permissions/backend/repository/database";
import { Table as RecordSubjectRole } from "@sps/rbac/relations/subjects-to-roles/backend/repository/database";
import {
  activeRecord,
  consistencyContext,
  trackRepositoryRead,
  withConsistencySnapshot,
} from "@sps/shared-backend-api";
import { CONSISTENCY_MAX_DEPENDENCIES } from "@sps/shared-utils";
import { Table } from "@sps/rbac/models/subject/backend/repository/database";
import {
  INVITED_CHAT_MEMBER_VARIANT,
  route as membershipRoute,
} from "@sps/social/relations/profiles-to-chats/sdk/model";
import { Table as SubjectTask } from "@sps/rbac/relations/subjects-to-crm-module-tasks/backend/repository/database";
import { Table as CrmTask } from "@sps/crm/models/task/backend/repository/database";
import { Table as StoreFunnel } from "@sps/ecommerce/relations/stores-to-crm-module-funnels/backend/repository/database";
import { Table as FunnelTask } from "@sps/crm/relations/funnels-to-tasks/backend/repository/database";
import { Table as StoreGrant } from "@sps/rbac/relations/subjects-to-ecommerce-module-stores/backend/repository/database";
import { Table as Profile } from "@sps/social/models/profile/backend/repository/database";
import { Table as SubjectProfile } from "@sps/rbac/relations/subjects-to-social-module-profiles/backend/repository/database";
import { Table as Message } from "@sps/social/models/message/backend/repository/database";
import { route as messageRoute } from "@sps/social/models/message/sdk/model";
import { Table as ProfileChat } from "@sps/social/relations/profiles-to-chats/backend/repository/database";
import { Table as SocialChat } from "@sps/social/models/chat/backend/repository/database";
import { route as chatRoute } from "@sps/social/models/chat/sdk/model";
import { Table as ChatTask } from "@sps/social/relations/chats-to-crm-module-tasks/backend/repository/database";
import { Table as ChatThread } from "@sps/social/relations/chats-to-threads/backend/repository/database";
import {
  ORDER_SUPPORT_THREAD_VARIANT,
  route as chatThreadRoute,
} from "@sps/social/relations/chats-to-threads/sdk/model";
import { Table as SocialThread } from "@sps/social/models/thread/backend/repository/database";
import { Table as ChatMessage } from "@sps/social/relations/chats-to-messages/backend/repository/database";
import { route as chatMessageRoute } from "@sps/social/relations/chats-to-messages/sdk/model";
import { route as threadMessageRoute } from "@sps/social/relations/threads-to-messages/sdk/model";
import { route as threadRoute } from "@sps/social/models/thread/sdk/model";
import { Table as ThreadMessage } from "@sps/social/relations/threads-to-messages/backend/repository/database";
import {
  and,
  desc,
  eq,
  exists,
  inArray,
  isNull,
  ne,
  not,
  notInArray,
  or,
  sql,
} from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { VisibilityQueries } from "./visibility";
export interface ISocialActivityScope {
  profileId?: string;
  subjectId: string;
  chatIds: string[];
  threadIds?: string[];
}
export interface ISocialReadScope {
  profileId?: string;
  subjectId: string;
  chatId: string;
  threadId: string;
  messageId: string;
}

export class ChatHistoryQueries {
  constructor(
    private readonly source: { readonly db: PostgresJsDatabase<any> },
  ) {}
  private get db() {
    return this.source.db;
  }
  private get visibility() {
    return new VisibilityQueries(this.db);
  }

  chatMessageVisibility(
    subjectId: string,
    visibility: Awaited<ReturnType<VisibilityQueries["recordVisibility"]>>,
  ) {
    const businessChat = exists(
      this.db
        .select({ id: ChatTask.id })
        .from(ChatTask)
        .where(
          and(activeRecord(ChatTask), eq(ChatTask.chatId, ChatThread.chatId)),
        ),
    );
    const specialChat = exists(
      this.db
        .select({ id: SocialChat.id })
        .from(SocialChat)
        .where(
          and(
            activeRecord(SocialChat),
            eq(SocialChat.id, ChatThread.chatId),
            inArray(SocialChat.variant, [
              "customer-work",
              "store-employee",
              "order-support",
            ]),
          ),
        ),
    );
    const scoped = or(businessChat, specialChat)!;
    return or(
      and(
        scoped,
        visibility(
          `/api/rbac/subjects/${subjectId}/social-module/chats`,
          ChatThread.chatId,
          { suffix: "/threads", requireRole: true },
        ),
      ),
      and(
        not(scoped),
        visibility(chatRoute, ChatThread.chatId),
        visibility(threadRoute, ChatThread.threadId),
        visibility(chatThreadRoute, ChatThread.id),
        visibility(messageRoute, Message.id),
        visibility(chatMessageRoute, ChatMessage.id),
        visibility(threadMessageRoute, ThreadMessage.id),
      ),
    );
  }

  private canReadSupportThread(subjectId: string | typeof Table.id) {
    const customer = this.db
      .select({ id: SubjectTask.id })
      .from(SubjectTask)
      .where(
        and(
          activeRecord(SubjectTask),
          eq(SubjectTask.crmModuleTaskId, CrmTask.id),
          eq(SubjectTask.subjectId, subjectId),
          eq(SubjectTask.variant, "customer"),
        ),
      );
    const storeOwner = this.db
      .select({ id: StoreGrant.id })
      .from(FunnelTask)
      .innerJoin(
        StoreFunnel,
        and(
          activeRecord(StoreFunnel),
          eq(StoreFunnel.funnelId, FunnelTask.funnelId),
        ),
      )
      .innerJoin(
        StoreGrant,
        and(
          activeRecord(StoreGrant),
          eq(StoreGrant.ecommerceModuleStoreId, StoreFunnel.storeId),
          eq(StoreGrant.variant, "owner"),
          eq(StoreGrant.subjectId, subjectId),
        ),
      )
      .where(
        and(
          activeRecord(FunnelTask),
          eq(FunnelTask.taskId, CrmTask.id),
          eq(FunnelTask.variant, "primary"),
        ),
      );
    return exists(
      this.db
        .select({ id: SocialThread.id })
        .from(SocialThread)
        .innerJoin(
          ChatTask,
          and(activeRecord(ChatTask), eq(ChatTask.chatId, ChatThread.chatId)),
        )
        .innerJoin(
          CrmTask,
          and(
            activeRecord(CrmTask),
            eq(CrmTask.id, ChatTask.crmModuleTaskId),
            sql`${CrmTask.id}::text = ${SocialThread.metadata}->>'orderSupportTaskId'`,
          ),
        )
        .where(
          and(
            activeRecord(SocialThread),
            eq(SocialThread.id, ChatThread.threadId),
            eq(CrmTask.status, "closed"),
            eq(CrmTask.outcome, "completed"),
            or(
              exists(customer),
              and(
                notInArray(Table.variant, ["agent", "anonymous", "hidden"]),
                exists(storeOwner),
              ),
            ),
          ),
        ),
    );
  }

  visibleChatThread(subjectId: string | typeof Table.id) {
    return or(
      ne(ChatThread.variant, ORDER_SUPPORT_THREAD_VARIANT),
      this.canReadSupportThread(subjectId),
    );
  }

  async trackSupportAccess({
    chatIds,
    threadIds,
    subjectId,
  }: {
    chatIds: string[];
    threadIds?: string[];
    subjectId?: string;
  }) {
    // The additional authorization graph only participates in the support
    // branch of visibleChatThread. ChatThread covers a change of variant.
    const support = await this.db
      .selectDistinct({ id: ChatTask.crmModuleTaskId })
      .from(ChatThread)
      .innerJoin(
        ChatTask,
        and(activeRecord(ChatTask), eq(ChatTask.chatId, ChatThread.chatId)),
      )
      .where(
        and(
          activeRecord(ChatThread),
          inArray(ChatThread.chatId, chatIds),
          threadIds ? inArray(ChatThread.threadId, threadIds) : undefined,
          eq(ChatThread.variant, ORDER_SUPPORT_THREAD_VARIANT),
        ),
      )
      .limit(CONSISTENCY_MAX_DEPENDENCIES);
    if (!support.length) return;
    const supportTasks = (column: "id" | "taskId" | "crmModuleTaskId") =>
      support.length === CONSISTENCY_MAX_DEPENDENCIES
        ? undefined
        : {
            and: [
              {
                column,
                method: "inArray" as const,
                value: support.map(({ id }) => id),
              },
            ],
          };
    const scope = subjectId
      ? {
          and: [
            { column: "subjectId", method: "eq" as const, value: subjectId },
          ],
        }
      : undefined;
    await Promise.all([
      trackRepositoryRead(CrmTask, this.db, supportTasks("id")),
      trackRepositoryRead(
        SubjectTask,
        this.db,
        scope ?? supportTasks("crmModuleTaskId"),
      ),
      trackRepositoryRead(FunnelTask, this.db, supportTasks("taskId")),
      trackRepositoryRead(StoreFunnel, this.db),
      trackRepositoryRead(StoreGrant, this.db, scope),
    ]);
  }

  async threadPresenceMembers(
    input: Omit<ISocialReadScope, "messageId">,
    allowedProfiles?: string[],
  ) {
    if (consistencyContext.getStore()?.complete) {
      const byChat = {
        and: [{ column: "chatId", method: "eq" as const, value: input.chatId }],
      };
      await Promise.all([
        trackRepositoryRead(ChatThread, this.db, byChat),
        trackRepositoryRead(ChatTask, this.db, byChat),
        trackRepositoryRead(ProfileChat, this.db, byChat),
        trackRepositoryRead(SocialChat, this.db, {
          and: [{ column: "id", method: "eq", value: input.chatId }],
        }),
        trackRepositoryRead(SocialThread, this.db, {
          and: [{ column: "id", method: "eq", value: input.threadId }],
        }),
        trackRepositoryRead(Profile, this.db),
        trackRepositoryRead(SubjectProfile, this.db),
        trackRepositoryRead(Table, this.db),
      ]);
      await this.trackSupportAccess({
        chatIds: [input.chatId],
        threadIds: [input.threadId],
      });
    }
    const rows = await this.db
      .selectDistinct({ subjectId: Table.id, profileId: Profile.id })
      .from(ChatThread)
      .innerJoin(
        SocialChat,
        and(activeRecord(SocialChat), eq(SocialChat.id, ChatThread.chatId)),
      )
      .innerJoin(
        SocialThread,
        and(
          activeRecord(SocialThread),
          eq(SocialThread.id, ChatThread.threadId),
        ),
      )
      .innerJoin(
        ProfileChat,
        and(
          activeRecord(ProfileChat),
          eq(ProfileChat.chatId, ChatThread.chatId),
        ),
      )
      .innerJoin(
        Profile,
        and(activeRecord(Profile), eq(Profile.id, ProfileChat.profileId)),
      )
      .innerJoin(
        SubjectProfile,
        and(
          activeRecord(SubjectProfile),
          eq(SubjectProfile.socialModuleProfileId, Profile.id),
        ),
      )
      .innerJoin(
        Table,
        and(activeRecord(Table), eq(Table.id, SubjectProfile.subjectId)),
      )
      .where(
        and(
          activeRecord(ChatThread),
          eq(ChatThread.chatId, input.chatId),
          eq(ChatThread.threadId, input.threadId),
          ne(SocialChat.variant, "hidden"),
          ne(SocialThread.variant, "hidden"),
          ne(ChatThread.variant, "hidden"),
          ne(ProfileChat.variant, "hidden"),
          inArray(SubjectProfile.variant, ["default", "telegram"]),
          notInArray(Profile.variant, [
            "artificial-intelligence",
            "agent",
            "hidden",
          ]),
          notInArray(Table.variant, ["agent", "anonymous", "hidden"]),
          this.visibleChatThread(Table.id),
          allowedProfiles ? inArray(Profile.id, allowedProfiles) : undefined,
        ),
      );
    if (
      !rows.some(
        (row) =>
          row.subjectId === input.subjectId &&
          row.profileId === input.profileId,
      )
    )
      throw new Error("Not Found error. This discussion is unavailable");
    return rows;
  }

  // The concrete membership UUID changes on rejoin. A template, a role-less
  // permission or the role of another Subject cannot unlock old messages.
  includesChatHistory() {
    return or(
      eq(ProfileChat.variant, "default"),
      and(
        eq(ProfileChat.variant, INVITED_CHAT_MEMBER_VARIANT),
        exists(
          this.db
            .select({ id: RecordPermission.id })
            .from(RecordPermission)
            .innerJoin(
              RecordRolePermission,
              and(
                activeRecord(RecordRolePermission),
                eq(RecordRolePermission.permissionId, RecordPermission.id),
              ),
            )
            .innerJoin(
              RecordSubjectRole,
              and(
                activeRecord(RecordSubjectRole),
                eq(RecordSubjectRole.roleId, RecordRolePermission.roleId),
              ),
            )
            .innerJoin(
              RecordRole,
              and(
                eq(RecordRole.id, RecordSubjectRole.roleId),
                activeRecord(RecordRole),
              ),
            )
            .where(
              and(
                activeRecord(RecordPermission),
                eq(RecordSubjectRole.subjectId, SubjectProfile.subjectId),
                eq(RecordPermission.type, "HTTP"),
                eq(RecordPermission.method, "GET"),
                eq(
                  RecordPermission.path,
                  sql`${membershipRoute + "/"} || ${ProfileChat.id}::text`,
                ),
              ),
            ),
        ),
      ),
    );
  }

  private chatHistoryMembers(subjectId: string, profileId?: string) {
    return and(
      eq(SubjectProfile.subjectId, subjectId),
      inArray(SubjectProfile.variant, ["default", "telegram"]),
      inArray(ProfileChat.variant, ["default", INVITED_CHAT_MEMBER_VARIANT]),
      ne(Profile.variant, "hidden"),
      profileId ? eq(ProfileChat.profileId, profileId) : undefined,
    );
  }

  async trackHistoryMembers({
    subjectId,
    profileId,
    chatIds,
  }: ISocialActivityScope) {
    if (!consistencyContext.getStore()?.complete) {
      return;
    }
    const subjectFilter = {
      and: [{ column: "subjectId", method: "eq" as const, value: subjectId }],
    };
    await Promise.all([
      trackRepositoryRead(ProfileChat, this.db, {
        and: [{ column: "chatId", method: "inArray", value: chatIds }],
      }),
      trackRepositoryRead(SubjectProfile, this.db, subjectFilter),
      trackRepositoryRead(Table, this.db, {
        and: [{ column: "id", method: "eq", value: subjectId }],
      }),
      trackRepositoryRead(SocialChat, this.db, {
        and: [{ column: "id", method: "inArray", value: chatIds }],
      }),
    ]);

    // Include hidden candidates. A profile can become visible without a
    // membership change. The two link scopes also cover an empty result.
    const members = await this.db
      .select({
        profileId: ProfileChat.profileId,
        variant: ProfileChat.variant,
      })
      .from(ProfileChat)
      .innerJoin(
        SubjectProfile,
        and(
          isNull(SubjectProfile.deletedAt),
          eq(SubjectProfile.socialModuleProfileId, ProfileChat.profileId),
        ),
      )
      .where(
        and(
          isNull(ProfileChat.deletedAt),
          eq(SubjectProfile.subjectId, subjectId),
          inArray(ProfileChat.chatId, chatIds),
          profileId ? eq(ProfileChat.profileId, profileId) : undefined,
        ),
      )
      .limit(CONSISTENCY_MAX_DEPENDENCIES);
    const truncated = members.length === CONSISTENCY_MAX_DEPENDENCIES;
    const profiles = members.map((member) => member.profileId);
    await trackRepositoryRead(
      Profile,
      this.db,
      truncated
        ? undefined
        : { and: [{ column: "id", method: "inArray", value: profiles }] },
    );
    return (
      truncated ||
      members.some((member) => member.variant === INVITED_CHAT_MEMBER_VARIANT)
    );
  }

  private async trackChatHistoryAccess(scope: ISocialActivityScope) {
    // Thread activity already checks grants through recordVisibility. A
    // standalone history read only needs them for an invited membership.
    if (!(await this.trackHistoryMembers(scope))) return;
    await Promise.all([
      trackRepositoryRead(RecordPermission, this.db),
      this.visibility.trackRoleAssignments(scope.subjectId),
    ]);
  }

  async chatHistory(input: Omit<ISocialReadScope, "threadId" | "messageId">) {
    return withConsistencySnapshot(() => this.readChatHistory(input));
  }

  private async readChatHistory(
    input: Omit<ISocialReadScope, "threadId" | "messageId">,
  ) {
    await this.trackChatHistoryAccess({
      subjectId: input.subjectId,
      profileId: input.profileId,
      chatIds: [input.chatId],
    });
    const rows = await this.db
      .select({
        joined: ProfileChat.createdAt,
        full: sql<boolean>`${this.includesChatHistory()}`,
      })
      .from(ProfileChat)
      .innerJoin(
        Profile,
        and(activeRecord(Profile), eq(Profile.id, ProfileChat.profileId)),
      )
      .innerJoin(
        SubjectProfile,
        and(
          activeRecord(SubjectProfile),
          eq(SubjectProfile.socialModuleProfileId, ProfileChat.profileId),
        ),
      )
      .where(
        and(
          activeRecord(ProfileChat),
          eq(ProfileChat.chatId, input.chatId),
          this.chatHistoryMembers(input.subjectId, input.profileId),
        ),
      )
      .orderBy(ProfileChat.createdAt);
    if (!rows.length) return null;
    return {
      after: rows.some(({ full }) => full) ? undefined : rows[0].joined,
    };
  }

  visibleChatHistory(subjectId: string, profileId?: string) {
    return or(
      exists(
        this.db
          .select({ id: SocialChat.id })
          .from(SocialChat)
          .where(
            and(
              activeRecord(SocialChat),
              eq(SocialChat.id, ChatMessage.chatId),
              notInArray(SocialChat.variant, ["default", "hidden"]),
            ),
          ),
      ),
      exists(
        this.db
          .select({ id: ProfileChat.id })
          .from(ProfileChat)
          .innerJoin(
            Profile,
            and(activeRecord(Profile), eq(Profile.id, ProfileChat.profileId)),
          )
          .innerJoin(
            SubjectProfile,
            and(
              activeRecord(SubjectProfile),
              eq(SubjectProfile.socialModuleProfileId, ProfileChat.profileId),
            ),
          )
          .where(
            and(
              activeRecord(ProfileChat),
              eq(ProfileChat.chatId, ChatMessage.chatId),
              this.chatHistoryMembers(subjectId, profileId),
              or(
                sql`${ChatMessage.createdAt} > ${ProfileChat.createdAt}`,
                this.includesChatHistory(),
              ),
            ),
          ),
      ),
    );
  }

  // Call under withChatSettingsLock. now() is the start of the transaction,
  // potentially before a competing sender or invitation acquired the lock.
  async chatPlacementTime(chatId: string, operation: "invite" | "send") {
    const other = operation === "send" ? ProfileChat : ChatMessage;
    await trackRepositoryRead(other, this.db, {
      and: [{ column: "chatId", method: "eq", value: chatId }],
    });
    const [row] = await this.db
      .select({
        time: sql<number>`floor(extract(epoch from greatest(
        clock_timestamp() at time zone 'UTC',
        max(${other.createdAt}) + interval '1 millisecond'
      )) * 1000)`,
      })
      .from(other)
      .where(and(activeRecord(other), eq(other.chatId, chatId)));
    return new Date(Number(row.time));
  }

  async telegramMessageBySource(
    chatId: string,
    threadId: string,
    sourceId: string,
  ) {
    await trackRepositoryRead(ThreadMessage, this.db, {
      and: [{ column: "threadId", method: "eq", value: threadId }],
    });
    await trackRepositoryRead(ChatMessage, this.db, {
      and: [{ column: "chatId", method: "eq", value: chatId }],
    });
    await trackRepositoryRead(Message, this.db, {
      and: [{ column: "sourceSystemId", method: "eq", value: sourceId }],
    });
    const inThread = exists(
      this.db
        .select({ id: ThreadMessage.id })
        .from(ThreadMessage)
        .where(
          and(
            activeRecord(ThreadMessage),
            eq(ThreadMessage.messageId, Message.id),
            eq(ThreadMessage.threadId, threadId),
          ),
        ),
    );
    const [existing] = await this.db
      .select({ id: Message.id, inThread: sql<boolean>`${inThread}` })
      .from(Message)
      .innerJoin(
        ChatMessage,
        and(activeRecord(ChatMessage), eq(ChatMessage.messageId, Message.id)),
      )
      .where(
        and(
          activeRecord(Message),
          eq(ChatMessage.chatId, chatId),
          eq(Message.sourceSystemId, sourceId),
        ),
      )
      .orderBy(desc(inThread), Message.createdAt, Message.id)
      .limit(1);
    return existing;
  }
}
