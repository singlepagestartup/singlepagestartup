import type { Service as Subject } from "../../index";
import {
  consistencyContext,
  withConsistencySnapshot,
} from "@sps/shared-backend-api";
import { CONSISTENCY_MAX_DEPENDENCIES } from "@sps/shared-utils";
import { route as membershipRoute } from "@sps/social/relations/profiles-to-chats/sdk/model";
import { route as messageRoute } from "@sps/social/models/message/sdk/model";
import { route as chatRoute } from "@sps/social/models/chat/sdk/model";
import { route as chatThreadRoute } from "@sps/social/relations/chats-to-threads/sdk/model";
import { route as chatMessageRoute } from "@sps/social/relations/chats-to-messages/sdk/model";
import { route as threadMessageRoute } from "@sps/social/relations/threads-to-messages/sdk/model";
import { route as threadRoute } from "@sps/social/models/thread/sdk/model";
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

export class Service {
  private readonly sources;
  constructor(protected readonly subject: Subject) {
    this.sources = {
      recordRole: subject.module.role.readProjection("record_role_records"),
      recordPermission: subject.module.role.module.permission.readProjection(
        "record_permission_records",
      ),
      recordRolePermission:
        subject.module.role.module.rolesToPermissions.readProjection(
          "record_role_permission_records",
        ),
      recordSubjectRole: subject.module.subjectsToRoles.readProjection(
        "record_subject_role_records",
      ),
      actor: subject.chatActorProjection("actor_records"),
      subjectTask: subject.module.subjectsToCrmModuleTasks.readProjection(
        "subject_task_records",
      ),
      crmTask: subject.modules.crm.task.readProjection("crm_task_records"),
      storeFunnel:
        subject.modules.ecommerce.storesToCrmModuleFunnels.readProjection(
          "store_funnel_records",
        ),
      funnelTask: subject.modules.crm.funnelsToTasks.readProjection(
        "funnel_task_records",
      ),
      storeGrant: subject.module.subjectsToEcommerceModuleStores.readProjection(
        "store_grant_records",
      ),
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
      chatTask:
        subject.modules.social.chatsToCrmModuleTasks.readProjection(
          "chat_task_records",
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
    };
  }

  chatMessageVisibility(
    subjectId: string,
    visibility: Awaited<
      ReturnType<Subject["permissionVisibility"]["recordVisibility"]>
    >,
  ) {
    const businessChat = exists(
      this.subject.readQueries
        .select({ id: this.sources.chatTask.records.id })
        .from(this.sources.chatTask.records)
        .where(
          and(
            eq(
              this.sources.chatTask.records.chatId,
              this.sources.chatThread.records.chatId,
            ),
          ),
        ),
    );
    const specialChat = exists(
      this.subject.readQueries
        .select({ id: this.sources.socialChat.records.id })
        .from(this.sources.socialChat.records)
        .where(
          and(
            eq(
              this.sources.socialChat.records.id,
              this.sources.chatThread.records.chatId,
            ),
            inArray(this.sources.socialChat.records.variant, [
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
          this.sources.chatThread.records.chatId,
          { suffix: "/threads", requireRole: true },
        ),
      ),
      and(
        not(scoped),
        visibility(chatRoute, this.sources.chatThread.records.chatId),
        visibility(threadRoute, this.sources.chatThread.records.threadId),
        visibility(chatThreadRoute, this.sources.chatThread.records.id),
        visibility(messageRoute, this.sources.message.records.id),
        visibility(chatMessageRoute, this.sources.chatMessage.records.id),
        visibility(threadMessageRoute, this.sources.threadMessage.records.id),
      ),
    );
  }

  private canReadSupportThread(
    subjectId: string | typeof this.sources.actor.records.id,
  ) {
    const customer = this.subject.readQueries
      .select({ id: this.sources.subjectTask.records.id })
      .from(this.sources.subjectTask.records)
      .where(
        and(
          eq(
            this.sources.subjectTask.records.crmModuleTaskId,
            this.sources.crmTask.records.id,
          ),
          eq(this.sources.subjectTask.records.subjectId, subjectId),
          eq(this.sources.subjectTask.records.variant, "customer"),
        ),
      );
    const storeOwner = this.subject.readQueries
      .select({ id: this.sources.storeGrant.records.id })
      .from(this.sources.funnelTask.records)
      .innerJoin(
        this.sources.storeFunnel.records,
        and(
          eq(
            this.sources.storeFunnel.records.funnelId,
            this.sources.funnelTask.records.funnelId,
          ),
        ),
      )
      .innerJoin(
        this.sources.storeGrant.records,
        and(
          eq(
            this.sources.storeGrant.records.ecommerceModuleStoreId,
            this.sources.storeFunnel.records.storeId,
          ),
          eq(this.sources.storeGrant.records.variant, "owner"),
          eq(this.sources.storeGrant.records.subjectId, subjectId),
        ),
      )
      .where(
        and(
          eq(
            this.sources.funnelTask.records.taskId,
            this.sources.crmTask.records.id,
          ),
          eq(this.sources.funnelTask.records.variant, "primary"),
        ),
      );
    return exists(
      this.subject.readQueries
        .select({ id: this.sources.socialThread.records.id })
        .from(this.sources.socialThread.records)
        .innerJoin(
          this.sources.chatTask.records,
          and(
            eq(
              this.sources.chatTask.records.chatId,
              this.sources.chatThread.records.chatId,
            ),
          ),
        )
        .innerJoin(
          this.sources.crmTask.records,
          and(
            eq(
              this.sources.crmTask.records.id,
              this.sources.chatTask.records.crmModuleTaskId,
            ),
            sql`${this.sources.crmTask.records.id}::text = ${this.sources.socialThread.records.metadata}->>'orderSupportTaskId'`,
          ),
        )
        .where(
          and(
            eq(
              this.sources.socialThread.records.id,
              this.sources.chatThread.records.threadId,
            ),
            eq(this.sources.crmTask.records.status, "closed"),
            eq(this.sources.crmTask.records.outcome, "completed"),
            or(
              exists(customer),
              and(
                notInArray(this.sources.actor.records.variant, [
                  "agent",
                  "anonymous",
                  "hidden",
                ]),
                exists(storeOwner),
              ),
            ),
          ),
        ),
    );
  }

  visibleChatThread(subjectId: string | typeof this.sources.actor.records.id) {
    return or(
      ne(this.sources.chatThread.records.variant, "order-support"),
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
    // branch of visibleChatThread. this.sources.chatThread.records covers a change of variant.
    const support = await this.subject.readQueries
      .selectDistinct({ id: this.sources.chatTask.records.crmModuleTaskId })
      .from(this.sources.chatThread.records)
      .innerJoin(
        this.sources.chatTask.records,
        and(
          eq(
            this.sources.chatTask.records.chatId,
            this.sources.chatThread.records.chatId,
          ),
        ),
      )
      .where(
        and(
          inArray(this.sources.chatThread.records.chatId, chatIds),
          threadIds
            ? inArray(this.sources.chatThread.records.threadId, threadIds)
            : undefined,
          eq(this.sources.chatThread.records.variant, "order-support"),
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
      this.sources.crmTask.track(supportTasks("id")),
      this.sources.subjectTask.track(scope ?? supportTasks("crmModuleTaskId")),
      this.sources.funnelTask.track(supportTasks("taskId")),
      this.sources.storeFunnel.track(),
      this.sources.storeGrant.track(scope),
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
        this.sources.chatThread.track(byChat),
        this.sources.chatTask.track(byChat),
        this.sources.profileChat.track(byChat),
        this.sources.socialChat.track({
          and: [{ column: "id", method: "eq", value: input.chatId }],
        }),
        this.sources.socialThread.track({
          and: [{ column: "id", method: "eq", value: input.threadId }],
        }),
        this.sources.profile.track(),
        this.sources.subjectProfile.track(),
        this.sources.actor.track(),
      ]);
      await this.trackSupportAccess({
        chatIds: [input.chatId],
        threadIds: [input.threadId],
      });
    }
    const rows = await this.subject.readQueries
      .selectDistinct({
        subjectId: this.sources.actor.records.id,
        profileId: this.sources.profile.records.id,
      })
      .from(this.sources.chatThread.records)
      .innerJoin(
        this.sources.socialChat.records,
        and(
          eq(
            this.sources.socialChat.records.id,
            this.sources.chatThread.records.chatId,
          ),
        ),
      )
      .innerJoin(
        this.sources.socialThread.records,
        and(
          eq(
            this.sources.socialThread.records.id,
            this.sources.chatThread.records.threadId,
          ),
        ),
      )
      .innerJoin(
        this.sources.profileChat.records,
        and(
          eq(
            this.sources.profileChat.records.chatId,
            this.sources.chatThread.records.chatId,
          ),
        ),
      )
      .innerJoin(
        this.sources.profile.records,
        and(
          eq(
            this.sources.profile.records.id,
            this.sources.profileChat.records.profileId,
          ),
        ),
      )
      .innerJoin(
        this.sources.subjectProfile.records,
        and(
          eq(
            this.sources.subjectProfile.records.socialModuleProfileId,
            this.sources.profile.records.id,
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
      .where(
        and(
          eq(this.sources.chatThread.records.chatId, input.chatId),
          eq(this.sources.chatThread.records.threadId, input.threadId),
          ne(this.sources.socialChat.records.variant, "hidden"),
          ne(this.sources.socialThread.records.variant, "hidden"),
          ne(this.sources.chatThread.records.variant, "hidden"),
          ne(this.sources.profileChat.records.variant, "hidden"),
          inArray(this.sources.subjectProfile.records.variant, [
            "default",
            "telegram",
          ]),
          notInArray(this.sources.profile.records.variant, [
            "artificial-intelligence",
            "agent",
            "hidden",
          ]),
          notInArray(this.sources.actor.records.variant, [
            "agent",
            "anonymous",
            "hidden",
          ]),
          this.visibleChatThread(this.sources.actor.records.id),
          allowedProfiles
            ? inArray(this.sources.profile.records.id, allowedProfiles)
            : undefined,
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
      eq(this.sources.profileChat.records.variant, "default"),
      and(
        eq(this.sources.profileChat.records.variant, "invited"),
        exists(
          this.subject.readQueries
            .select({ id: this.sources.recordPermission.records.id })
            .from(this.sources.recordPermission.records)
            .innerJoin(
              this.sources.recordRolePermission.records,
              and(
                eq(
                  this.sources.recordRolePermission.records.permissionId,
                  this.sources.recordPermission.records.id,
                ),
              ),
            )
            .innerJoin(
              this.sources.recordSubjectRole.records,
              and(
                eq(
                  this.sources.recordSubjectRole.records.roleId,
                  this.sources.recordRolePermission.records.roleId,
                ),
              ),
            )
            .innerJoin(
              this.sources.recordRole.records,
              and(
                eq(
                  this.sources.recordRole.records.id,
                  this.sources.recordSubjectRole.records.roleId,
                ),
              ),
            )
            .where(
              and(
                eq(
                  this.sources.recordSubjectRole.records.subjectId,
                  this.sources.subjectProfile.records.subjectId,
                ),
                eq(this.sources.recordPermission.records.type, "HTTP"),
                eq(this.sources.recordPermission.records.method, "GET"),
                eq(
                  this.sources.recordPermission.records.path,
                  sql`${membershipRoute + "/"} || ${this.sources.profileChat.records.id}::text`,
                ),
              ),
            ),
        ),
      ),
    );
  }

  private chatHistoryMembers(subjectId: string, profileId?: string) {
    return and(
      eq(this.sources.subjectProfile.records.subjectId, subjectId),
      inArray(this.sources.subjectProfile.records.variant, [
        "default",
        "telegram",
      ]),
      inArray(this.sources.profileChat.records.variant, ["default", "invited"]),
      ne(this.sources.profile.records.variant, "hidden"),
      profileId
        ? eq(this.sources.profileChat.records.profileId, profileId)
        : undefined,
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
      this.sources.profileChat.track({
        and: [{ column: "chatId", method: "inArray", value: chatIds }],
      }),
      this.sources.subjectProfile.track(subjectFilter),
      this.sources.actor.track({
        and: [{ column: "id", method: "eq", value: subjectId }],
      }),
      this.sources.socialChat.track({
        and: [{ column: "id", method: "inArray", value: chatIds }],
      }),
    ]);

    // Include hidden candidates. A profile can become visible without a
    // membership change. The two link scopes also cover an empty result.
    const members = await this.subject.readQueries
      .select({
        profileId: this.sources.profileChat.records.profileId,
        variant: this.sources.profileChat.records.variant,
      })
      .from(this.sources.profileChat.records)
      .innerJoin(
        this.sources.subjectProfile.records,
        and(
          isNull(this.sources.subjectProfile.records.deletedAt),
          eq(
            this.sources.subjectProfile.records.socialModuleProfileId,
            this.sources.profileChat.records.profileId,
          ),
        ),
      )
      .where(
        and(
          isNull(this.sources.profileChat.records.deletedAt),
          eq(this.sources.subjectProfile.records.subjectId, subjectId),
          inArray(this.sources.profileChat.records.chatId, chatIds),
          profileId
            ? eq(this.sources.profileChat.records.profileId, profileId)
            : undefined,
        ),
      )
      .limit(CONSISTENCY_MAX_DEPENDENCIES);
    const truncated = members.length === CONSISTENCY_MAX_DEPENDENCIES;
    const profiles = members.map((member) => member.profileId);
    await this.sources.profile.track(
      truncated
        ? undefined
        : { and: [{ column: "id", method: "inArray", value: profiles }] },
    );
    return truncated || members.some((member) => member.variant === "invited");
  }

  private async trackChatHistoryAccess(scope: ISocialActivityScope) {
    // Thread activity already checks grants through recordVisibility. A
    // standalone history read only needs them for an invited membership.
    if (!(await this.trackHistoryMembers(scope))) return;
    await Promise.all([
      this.sources.recordPermission.track(),
      this.subject.permissionVisibility.trackRoleAssignments(scope.subjectId),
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
    const rows = await this.subject.readQueries
      .select({
        joined: this.sources.profileChat.records.createdAt,
        full: sql<boolean>`${this.includesChatHistory()}`,
      })
      .from(this.sources.profileChat.records)
      .innerJoin(
        this.sources.profile.records,
        and(
          eq(
            this.sources.profile.records.id,
            this.sources.profileChat.records.profileId,
          ),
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
      .where(
        and(
          eq(this.sources.profileChat.records.chatId, input.chatId),
          this.chatHistoryMembers(input.subjectId, input.profileId),
        ),
      )
      .orderBy(this.sources.profileChat.records.createdAt);
    if (!rows.length) return null;
    return {
      after: rows.some(({ full }) => full) ? undefined : rows[0].joined,
    };
  }

  visibleChatHistory(subjectId: string, profileId?: string) {
    return or(
      exists(
        this.subject.readQueries
          .select({ id: this.sources.socialChat.records.id })
          .from(this.sources.socialChat.records)
          .where(
            and(
              eq(
                this.sources.socialChat.records.id,
                this.sources.chatMessage.records.chatId,
              ),
              notInArray(this.sources.socialChat.records.variant, [
                "default",
                "hidden",
              ]),
            ),
          ),
      ),
      exists(
        this.subject.readQueries
          .select({ id: this.sources.profileChat.records.id })
          .from(this.sources.profileChat.records)
          .innerJoin(
            this.sources.profile.records,
            and(
              eq(
                this.sources.profile.records.id,
                this.sources.profileChat.records.profileId,
              ),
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
          .where(
            and(
              eq(
                this.sources.profileChat.records.chatId,
                this.sources.chatMessage.records.chatId,
              ),
              this.chatHistoryMembers(subjectId, profileId),
              or(
                sql`${this.sources.chatMessage.records.createdAt} > ${this.sources.profileChat.records.createdAt}`,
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
    const selection =
      operation === "send"
        ? this.sources.profileChat
        : this.sources.chatMessage;
    const other = selection.records;
    await selection.track({
      and: [{ column: "chatId", method: "eq", value: chatId }],
    });
    const [row] = await this.subject.readQueries
      .select({
        time: sql<number>`floor(extract(epoch from greatest(
        clock_timestamp() at time zone 'UTC',
        max(${other.createdAt}) + interval '1 millisecond'
      )) * 1000)`,
      })
      .from(other)
      .where(and(eq(other.chatId, chatId)));
    return new Date(Number(row.time));
  }

  async telegramMessageBySource(
    chatId: string,
    threadId: string,
    sourceId: string,
  ) {
    await this.sources.threadMessage.track({
      and: [{ column: "threadId", method: "eq", value: threadId }],
    });
    await this.sources.chatMessage.track({
      and: [{ column: "chatId", method: "eq", value: chatId }],
    });
    await this.sources.message.track({
      and: [{ column: "sourceSystemId", method: "eq", value: sourceId }],
    });
    const inThread = exists(
      this.subject.readQueries
        .select({ id: this.sources.threadMessage.records.id })
        .from(this.sources.threadMessage.records)
        .where(
          and(
            eq(
              this.sources.threadMessage.records.messageId,
              this.sources.message.records.id,
            ),
            eq(this.sources.threadMessage.records.threadId, threadId),
          ),
        ),
    );
    const [existing] = await this.subject.readQueries
      .select({
        id: this.sources.message.records.id,
        inThread: sql<boolean>`${inThread}`,
      })
      .from(this.sources.message.records)
      .innerJoin(
        this.sources.chatMessage.records,
        and(
          eq(
            this.sources.chatMessage.records.messageId,
            this.sources.message.records.id,
          ),
        ),
      )
      .where(
        and(
          eq(this.sources.chatMessage.records.chatId, chatId),
          eq(this.sources.message.records.sourceSystemId, sourceId),
        ),
      )
      .orderBy(
        desc(inThread),
        this.sources.message.records.createdAt,
        this.sources.message.records.id,
      )
      .limit(1);
    return existing;
  }
}
