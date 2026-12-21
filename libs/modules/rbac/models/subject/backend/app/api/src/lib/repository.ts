import "reflect-metadata";
import { alias } from "drizzle-orm/pg-core";
import { Table as RecordPermission } from "@sps/rbac/models/permission/backend/repository/database";
import { Table as RecordRole } from "@sps/rbac/models/role/backend/repository/database";
import { Table as RecordRolePermission } from "@sps/rbac/relations/roles-to-permissions/backend/repository/database";
import { Table as RecordSubjectRole } from "@sps/rbac/relations/subjects-to-roles/backend/repository/database";
import { injectFromBase, injectable } from "inversify";
import {
  DatabaseRepository,
  consistencyContext,
  trackRepositoryRead,
  withConsistencySnapshot,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { CONSISTENCY_MAX_DEPENDENCIES } from "@sps/shared-utils";
import { Table } from "@sps/rbac/models/subject/backend/repository/database";
import {
  INVITED_CHAT_MEMBER_VARIANT,
  route as membershipRoute,
} from "@sps/social/relations/profiles-to-chats/sdk/model";
import {
  Table as Action,
  operationVariant,
} from "@sps/rbac/models/action/backend/repository/database";
import { Table as OrderIntent } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/backend/repository/database";
import { Table as PaymentIntent } from "@sps/billing/models/payment-intent/backend/repository/database";
import { Table as IntentInvoice } from "@sps/billing/relations/payment-intents-to-invoices/backend/repository/database";
import { Table as Invoice } from "@sps/billing/models/invoice/backend/repository/database";
import { Table as SubjectOrder } from "@sps/rbac/relations/subjects-to-ecommerce-module-orders/backend/repository/database";
import { Table as SubjectTask } from "@sps/rbac/relations/subjects-to-crm-module-tasks/backend/repository/database";
import { Table as CrmTask } from "@sps/crm/models/task/backend/repository/database";
import { STORE_EMPLOYEE_TRAINING_KEY_PREFIX } from "@sps/crm/models/task/sdk/model";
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
import { ORDER_SUPPORT_THREAD_VARIANT } from "@sps/social/relations/chats-to-threads/sdk/model";
import { Table as SocialThread } from "@sps/social/models/thread/backend/repository/database";
import { Table as ChatMessage } from "@sps/social/relations/chats-to-messages/backend/repository/database";
import { route as chatMessageRoute } from "@sps/social/relations/chats-to-messages/sdk/model";
import { route as threadMessageRoute } from "@sps/social/relations/threads-to-messages/sdk/model";
import { route as chatThreadRoute } from "@sps/social/relations/chats-to-threads/sdk/model";
import { route as threadRoute } from "@sps/social/models/thread/sdk/model";
import { Table as ThreadMessage } from "@sps/social/relations/threads-to-messages/backend/repository/database";
import { Table as ProfileMessage } from "@sps/social/relations/profiles-to-messages/backend/repository/database";
import { Table as BroadcastChannel } from "@sps/broadcast/models/channel/backend/repository/database";
import { Table as Delivery } from "@sps/broadcast/relations/channels-to-messages/backend/repository/database";
import { Table as MessageFile } from "@sps/social/relations/messages-to-file-storage-module-files/backend/repository/database";
import { Table as EcommerceProduct } from "@sps/ecommerce/models/product/backend/repository/database";
import { Table as Category } from "@sps/ecommerce/models/category/backend/repository/database";
import { Table as Attribute } from "@sps/ecommerce/models/attribute/backend/repository/database";
import { Table as AttributeKey } from "@sps/ecommerce/models/attribute-key/backend/repository/database";
import { Table as KeyAttribute } from "@sps/ecommerce/relations/attribute-keys-to-attributes/backend/repository/database";
import { Table as AttributeCurrency } from "@sps/ecommerce/relations/attributes-to-billing-module-currencies/backend/repository/database";
import { Table as StoreAttribute } from "@sps/ecommerce/relations/stores-to-attributes/backend/repository/database";
import { Table as ProductAttribute } from "@sps/ecommerce/relations/products-to-attributes/backend/repository/database";
import { Table as OfferAttribute } from "@sps/ecommerce/relations/stores-to-products-to-attributes/backend/repository/database";
import {
  reservedCatalogKeySlugs,
  sensitiveCatalogKeySlugPattern,
  type IStoreCatalogDirectoryItem,
  type TStoreCatalogDirectoryKind,
} from "@sps/rbac/models/subject/sdk/model/src/lib/store-catalog-directories";
import { Table as EcommerceOrder } from "@sps/ecommerce/models/order/backend/repository/database";
import { Table as EcommerceOffer } from "@sps/ecommerce/relations/stores-to-products/backend/repository/database";
import { Table as EcommerceOrderLine } from "@sps/ecommerce/relations/orders-to-products/backend/repository/database";
import { Table as OrderLineOffer } from "@sps/ecommerce/relations/orders-to-products-to-stores-to-products/backend/repository/database";
import { Table as EcommerceStoreOrder } from "@sps/ecommerce/relations/stores-to-orders/backend/repository/database";
import { Table as CrmTaskOffer } from "@sps/ecommerce/relations/stores-to-products-to-crm-module-tasks/backend/repository/database";
import { Table as CrmTaskOrder } from "@sps/ecommerce/relations/orders-to-crm-module-tasks/backend/repository/database";
import { storeProductOfferVariants } from "@sps/rbac/models/subject/sdk/model/src/lib/ecommerce-catalog";
import { CRM_WORKSPACE_STAFF_MESSAGE_PREFIX } from "@sps/rbac/models/subject/sdk/model/src/lib/crm-workspace";
import {
  and,
  count,
  countDistinct,
  desc,
  eq,
  gt,
  exists,
  inArray,
  isNull,
  like,
  lte,
  ne,
  not,
  notExists,
  notLike,
  notInArray,
  type SQL,
  type SQLWrapper,
  or,
  sql,
  sum,
} from "drizzle-orm";

interface IStoreCatalogPage {
  storeId: string;
  offerVariants: string[];
  limit: number;
  offset: number;
  search?: string;
}

interface ISocialActivityScope {
  profileId?: string;
  subjectId: string;
  chatIds: string[];
  threadIds?: string[];
}

interface ISocialReadScope {
  profileId?: string;
  subjectId: string;
  chatId: string;
  threadId: string;
  messageId: string;
}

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

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async personalRoleId(subjectId: string, create = true) {
    return this.withScopedLocks("rbac.personal-role", [subjectId], async () => {
      const current = await this.db
        .select({
          id: RecordRole.id,
          availableOnRegistration: RecordRole.availableOnRegistration,
        })
        .from(RecordRole)
        .innerJoin(
          RecordSubjectRole,
          eq(RecordSubjectRole.roleId, RecordRole.id),
        )
        .where(
          and(
            eq(RecordSubjectRole.subjectId, subjectId),
            eq(RecordRole.variant, "personal"),
          ),
        )
        .orderBy(RecordRole.id)
        .limit(2)
        .for("update");
      if (current.length > 1 || current[0]?.availableOnRegistration) {
        throw new Error("Conflict error. Personal role is ambiguous");
      }
      if (current.length) {
        const [foreign] = await this.db
          .select({ id: RecordSubjectRole.id })
          .from(RecordSubjectRole)
          .where(
            and(
              eq(RecordSubjectRole.roleId, current[0].id),
              ne(RecordSubjectRole.subjectId, subjectId),
            ),
          )
          .limit(1);
        if (foreign) {
          throw new Error("Conflict error. Personal role is shared");
        }
        return current[0].id;
      }
      if (!create) {
        throw new Error("Conflict error. Personal role unavailable");
      }
      const slug = `subject-${subjectId}`;
      const [role] = await this.db
        .insert(RecordRole)
        .values({
          slug,
          title: slug,
          variant: "personal",
          availableOnRegistration: false,
        })
        .onConflictDoNothing()
        .returning({ id: RecordRole.id });
      if (!role) {
        throw new Error("Conflict error. Personal role unavailable");
      }
      await this.db
        .insert(RecordSubjectRole)
        .values({ subjectId, roleId: role.id });
      return role.id;
    });
  }

  async issueRecordPermissions(
    paths: readonly string[],
    roleIds: readonly string[] = [],
  ) {
    const distinct = [...new Set(paths)].sort();
    if (!distinct.length) return;
    const roles = [...new Set(roleIds)].sort();
    await this.inTransaction(async () => {
      await this.db
        .insert(RecordPermission)
        .values(distinct.map((path) => ({ type: "HTTP", method: "GET", path })))
        .onConflictDoNothing({
          target: [
            RecordPermission.type,
            RecordPermission.method,
            RecordPermission.path,
          ],
        });
      // Replaying the creation default must preserve any existing role restrictions.
      if (!roles.length) return;
      const rows = await this.db
        .select({ id: RecordPermission.id })
        .from(RecordPermission)
        .where(
          and(
            eq(RecordPermission.type, "HTTP"),
            eq(RecordPermission.method, "GET"),
            inArray(RecordPermission.path, distinct),
          ),
        )
        .orderBy(RecordPermission.path)
        .for("key share");
      if (rows.length !== distinct.length)
        throw new Error(
          "Conflict error. Record permission was removed during grant",
        );
      await this.db
        .insert(RecordRolePermission)
        .values(
          rows.flatMap(({ id }) =>
            roles.map((roleId) => ({ roleId, permissionId: id })),
          ),
        )
        .onConflictDoNothing({
          target: [
            RecordRolePermission.roleId,
            RecordRolePermission.permissionId,
          ],
        });
    });
  }

  async removeRecordPermissions(paths: readonly string[]) {
    if (!paths.length) return;
    await this.db
      .delete(RecordPermission)
      .where(
        and(
          eq(RecordPermission.type, "HTTP"),
          inArray(RecordPermission.method, ["GET", "HEAD"]),
          inArray(RecordPermission.path, [...paths]),
        ),
      );
  }

  async recordVisibility(subjectId?: string) {
    await Promise.all([
      trackRepositoryRead(RecordPermission, this.db),
      trackRepositoryRead(RecordRolePermission, this.db),
      ...(subjectId
        ? [
            trackRepositoryRead(RecordSubjectRole, this.db, {
              and: [{ column: "subjectId", method: "eq", value: subjectId }],
            }),
          ]
        : []),
    ]);
    const permission = alias(RecordPermission, "visible_permission");
    const roleGrant = alias(RecordRolePermission, "visible_role_grant");
    const subjectRole = alias(RecordSubjectRole, "visible_subject_role");
    const exactPermission = alias(RecordPermission, "exact_permission");
    const attached = this.db
      .select({ id: roleGrant.id })
      .from(roleGrant)
      .where(eq(roleGrant.permissionId, permission.id));
    const own = subjectId
      ? exists(
          this.db
            .select({ id: roleGrant.id })
            .from(roleGrant)
            .innerJoin(subjectRole, eq(subjectRole.roleId, roleGrant.roleId))
            .where(
              and(
                eq(roleGrant.permissionId, permission.id),
                eq(subjectRole.subjectId, subjectId),
              ),
            ),
        )
      : undefined;
    return (
      route: string,
      id: SQLWrapper,
      options: {
        suffix?: string;
        requireRole?: boolean;
        fallback?: {
          collection: string;
          permissionId: string;
          permissionPath: string;
        };
      } = {},
    ) => {
      const fallback = options.fallback;
      const recordPath = sql`${route + "/"}::text || ${id}::text || ${options.suffix ?? ""}::text`;
      const exact = and(
        eq(permission.method, "GET"),
        eq(permission.path, recordPath),
      );
      const readable = options.requireRole
        ? (own ?? sql`false`)
        : or(notExists(attached), own);
      let collectionFallback;
      if (
        fallback &&
        route === fallback.collection &&
        !options.suffix &&
        !options.requireRole
      ) {
        collectionFallback = and(
          eq(permission.id, fallback.permissionId),
          eq(permission.path, fallback.permissionPath),
          eq(permission.method, "GET"),
          notExists(
            this.db
              .select({ id: exactPermission.id })
              .from(exactPermission)
              .where(
                and(
                  eq(exactPermission.type, "HTTP"),
                  eq(exactPermission.method, "GET"),
                  eq(exactPermission.path, recordPath),
                ),
              ),
          ),
          readable,
        );
      }
      return exists(
        this.db
          .select({ id: permission.id })
          .from(permission)
          .where(
            and(
              eq(permission.type, "HTTP"),
              or(
                and(exact, readable),
                collectionFallback,
                options.requireRole
                  ? undefined
                  : own &&
                      and(
                        eq(permission.method, "*"),
                        eq(permission.path, "*"),
                        own,
                      ),
              ),
            ),
          ),
      );
    };
  }

  private chatMessageVisibility(
    subjectId: string,
    visibility: Awaited<ReturnType<Repository["recordVisibility"]>>,
  ) {
    const businessChat = exists(
      this.db
        .select({ id: ChatTask.id })
        .from(ChatTask)
        .where(eq(ChatTask.chatId, ChatThread.chatId)),
    );
    const specialChat = exists(
      this.db
        .select({ id: SocialChat.id })
        .from(SocialChat)
        .where(
          and(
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

  async readableRecordPaths(
    subjectId: string | undefined,
    paths: readonly string[],
  ) {
    if (!paths.length) {
      return new Set<string>();
    }
    const records = paths.map((path) => {
      const end = path.lastIndexOf("/");
      return { collection: path.slice(0, end), id: path.slice(end + 1) };
    });
    const collections = [
      ...new Set(records.map(({ collection }) => collection)),
    ];
    const visibility = await this.recordVisibility(subjectId);
    const rows = await this.db
      .select({
        path: sql<string>`candidate.collection || '/' || candidate.id`,
      })
      .from(
        sql`(values ${sql.join(
          records.map(
            ({ collection, id }) => sql`(${collection}::text, ${id}::text)`,
          ),
          sql`, `,
        )}) as candidate(collection, id)`,
      )
      .where(
        or(
          ...collections.map((collection) =>
            and(
              eq(sql`candidate.collection`, collection),
              visibility(collection, sql`candidate.id`),
            ),
          ),
        ),
      );
    return new Set(rows.map(({ path }) => path));
  }

  async readableChatIds(subjectId: string, ids: string[]) {
    if (!ids.length) {
      return new Set<string>();
    }
    const visibility = await this.recordVisibility(subjectId);
    await trackRepositoryRead(SocialChat, this.db, {
      and: [{ column: "id", method: "inArray", value: ids }],
    });
    const rows = await this.db
      .select({ id: SocialChat.id })
      .from(SocialChat)
      .where(
        and(inArray(SocialChat.id, ids), visibility(chatRoute, SocialChat.id)),
      );
    return new Set(rows.map(({ id }) => id));
  }

  async readableChatMessageIds(
    scope: { subjectId: string; chatId: string; threadId?: string },
    ids: string[],
    after?: Date,
  ) {
    if (!ids.length) {
      return new Set<string>();
    }
    const visibility = await this.recordVisibility(scope.subjectId);
    await Promise.all([
      trackRepositoryRead(ChatMessage, this.db, {
        and: [{ column: "chatId", method: "eq", value: scope.chatId }],
      }),
      trackRepositoryRead(Message, this.db, {
        and: [{ column: "id", method: "inArray", value: ids }],
      }),
      ...(scope.threadId
        ? [
            trackRepositoryRead(ThreadMessage, this.db, {
              and: [
                { column: "threadId", method: "eq", value: scope.threadId },
              ],
            }),
          ]
        : []),
    ]);
    const thread = scope.threadId
      ? exists(
          this.db
            .select({ id: ThreadMessage.id })
            .from(ThreadMessage)
            .innerJoin(
              ChatThread,
              eq(ChatThread.threadId, ThreadMessage.threadId),
            )
            .where(
              and(
                eq(ThreadMessage.threadId, scope.threadId),
                eq(ThreadMessage.messageId, Message.id),
                eq(ChatThread.chatId, scope.chatId),
                visibility(threadRoute, ChatThread.threadId),
                visibility(chatThreadRoute, ChatThread.id),
                visibility(threadMessageRoute, ThreadMessage.id),
              ),
            ),
        )
      : undefined;
    const rows = await this.db
      .select({ id: Message.id })
      .from(Message)
      .innerJoin(ChatMessage, eq(ChatMessage.messageId, Message.id))
      .where(
        and(
          eq(ChatMessage.chatId, scope.chatId),
          inArray(Message.id, ids),
          after &&
            and(
              eq(ChatMessage.variant, "default"),
              gt(ChatMessage.createdAt, after),
            ),
          visibility(messageRoute, Message.id),
          visibility(chatMessageRoute, ChatMessage.id),
          thread,
        ),
      );
    return new Set(rows.map(({ id }) => id));
  }

  async workspaceStaffTaskIds(subjectId: string) {
    const subjectFilter = {
      and: [{ column: "subjectId", method: "eq" as const, value: subjectId }],
    };
    await Promise.all([
      trackRepositoryRead(SubjectTask, this.db, subjectFilter),
      trackRepositoryRead(SubjectProfile, this.db, subjectFilter),
      trackRepositoryRead(ProfileChat, this.db),
      trackRepositoryRead(ChatTask, this.db),
      trackRepositoryRead(CrmTask, this.db),
    ]);
    const assigned = this.db
      .select({ id: SubjectTask.crmModuleTaskId })
      .from(SubjectTask)
      .innerJoin(CrmTask, eq(CrmTask.id, SubjectTask.crmModuleTaskId))
      .where(
        and(
          eq(SubjectTask.subjectId, subjectId),
          eq(SubjectTask.variant, "active"),
          eq(CrmTask.assigneeKind, "human"),
        ),
      );
    const invited = this.db
      .select({ id: ChatTask.crmModuleTaskId })
      .from(SubjectProfile)
      .innerJoin(
        ProfileChat,
        eq(ProfileChat.profileId, SubjectProfile.socialModuleProfileId),
      )
      .innerJoin(ChatTask, eq(ChatTask.chatId, ProfileChat.chatId))
      .where(
        and(
          eq(SubjectProfile.subjectId, subjectId),
          eq(SubjectProfile.variant, "default"),
          eq(ProfileChat.variant, "participant"),
        ),
      );
    const rows = await assigned.union(invited);
    return new Set(rows.map(({ id }) => id));
  }

  async activeAtPublication(
    taskId: string,
    subjectId: string,
    publishedAt: string,
  ) {
    const [active] = await this.db
      .select({ id: SubjectTask.id })
      .from(SubjectTask)
      .where(
        and(
          eq(SubjectTask.crmModuleTaskId, taskId),
          eq(SubjectTask.subjectId, subjectId),
          eq(SubjectTask.variant, "active"),
          sql`${SubjectTask.updatedAt} <= ${publishedAt}::timestamp`,
        ),
      )
      .limit(1);
    return Boolean(active);
  }

  async customerMessagesWhileWaiting(
    taskId: string,
    customerId: string,
    since: Date,
    before: Date,
    messageId?: string,
  ) {
    // Delivery.createdAt is stamped by PostgreSQL when Social publishes. A supplied
    // display timestamp cannot backdate a message into a previous waiting period.
    return this.db
      .selectDistinct({ id: Message.id })
      .from(ChatTask)
      .innerJoin(ChatMessage, eq(ChatMessage.chatId, ChatTask.chatId))
      .innerJoin(Message, eq(Message.id, ChatMessage.messageId))
      .innerJoin(
        ProfileMessage,
        and(
          eq(ProfileMessage.messageId, Message.id),
          eq(ProfileMessage.variant, "default"),
        ),
      )
      .innerJoin(
        SubjectProfile,
        and(
          eq(SubjectProfile.socialModuleProfileId, ProfileMessage.profileId),
          eq(SubjectProfile.subjectId, customerId),
          inArray(SubjectProfile.variant, ["default", "telegram"]),
        ),
      )
      .innerJoin(Delivery, sql`${Delivery.deliveryKey} = ${Message.id}::text`)
      .innerJoin(BroadcastChannel, eq(BroadcastChannel.id, Delivery.channelId))
      .where(
        and(
          eq(ChatTask.crmModuleTaskId, taskId),
          eq(Message.variant, "customer-work"),
          isNull(Message.workReplyKey),
          eq(BroadcastChannel.slug, "rbac-social-message-delivery"),
          isNull(Delivery.finishedAt),
          sql`${Delivery.createdAt} >= ${since.toISOString()}::timestamptz`,
          sql`${Delivery.createdAt} < ${before.toISOString()}::timestamptz`,
          messageId ? eq(Message.id, messageId) : undefined,
        ),
      );
  }

  async earlierWorkMessages(
    threadId: string,
    messageId: string,
    profileId: string,
  ) {
    return this.db
      .select({ id: Message.id })
      .from(ThreadMessage)
      .innerJoin(Message, eq(Message.id, ThreadMessage.messageId))
      .innerJoin(Delivery, sql`${Delivery.deliveryKey} = ${Message.id}::text`)
      .innerJoin(BroadcastChannel, eq(BroadcastChannel.id, Delivery.channelId))
      .where(
        and(
          eq(ThreadMessage.threadId, threadId),
          eq(Message.variant, "customer-work"),
          isNull(Message.workReplyKey),
          eq(BroadcastChannel.slug, "rbac-social-message-delivery"),
          isNull(Delivery.finishedAt),
          sql`(${ThreadMessage.orderIndex}, ${ThreadMessage.createdAt}, ${ThreadMessage.id}) < (
          SELECT ${ThreadMessage.orderIndex}, ${ThreadMessage.createdAt}, ${ThreadMessage.id}
          FROM ${ThreadMessage} WHERE ${ThreadMessage.threadId} = ${threadId} AND ${ThreadMessage.messageId} = ${messageId}
          ORDER BY ${ThreadMessage.orderIndex}, ${ThreadMessage.createdAt}, ${ThreadMessage.id} LIMIT 1)`,
          notExists(
            this.db
              .select({ id: ProfileMessage.id })
              .from(ProfileMessage)
              .where(
                and(
                  eq(ProfileMessage.messageId, Message.id),
                  eq(ProfileMessage.profileId, profileId),
                  eq(ProfileMessage.variant, "read"),
                ),
              ),
          ),
        ),
      )
      .orderBy(
        ThreadMessage.orderIndex,
        ThreadMessage.createdAt,
        ThreadMessage.id,
      );
  }

  async recentConsultationMessages(
    taskIds: string[],
    customerId: string,
    since: Date,
    limit: number,
  ) {
    if (!taskIds.length) return [];
    return this.db
      .selectDistinct({ id: Message.id, createdAt: Message.createdAt })
      .from(ChatTask)
      .innerJoin(ChatMessage, eq(ChatMessage.chatId, ChatTask.chatId))
      .innerJoin(Message, eq(Message.id, ChatMessage.messageId))
      .innerJoin(ProfileMessage, eq(ProfileMessage.messageId, Message.id))
      .innerJoin(
        SubjectProfile,
        eq(SubjectProfile.socialModuleProfileId, ProfileMessage.profileId),
      )
      .where(
        and(
          inArray(ChatTask.crmModuleTaskId, taskIds),
          eq(Message.variant, "customer-work"),
          isNull(Message.workReplyKey),
          eq(ProfileMessage.variant, "default"),
          eq(SubjectProfile.subjectId, customerId),
          inArray(SubjectProfile.variant, ["default", "telegram"]),
          sql`${Message.createdAt} >= ${since.toISOString()}::timestamptz`,
        ),
      )
      .orderBy(desc(Message.createdAt))
      .limit(limit);
  }

  async workConversationHistory(scope: {
    chatId: string;
    threadId: string;
    messageId?: string;
    through?: Date;
  }) {
    const { chatId, threadId, messageId, through } = scope;
    await Promise.all([
      trackRepositoryRead(ThreadMessage, this.db, {
        and: [{ column: "threadId", method: "eq", value: threadId }],
      }),
      trackRepositoryRead(ChatMessage, this.db, {
        and: [{ column: "chatId", method: "eq", value: chatId }],
      }),
      trackRepositoryRead(Message, this.db),
      trackRepositoryRead(ProfileMessage, this.db),
    ]);
    if (!through && !messageId) {
      throw new Error("Validation error. A conversation boundary is required");
    }
    const boundary = messageId
      ? sql`(${ThreadMessage.orderIndex}, ${ThreadMessage.createdAt}, ${ThreadMessage.id}) <= (
          SELECT ${ThreadMessage.orderIndex}, ${ThreadMessage.createdAt}, ${ThreadMessage.id}
          FROM ${ThreadMessage} WHERE ${ThreadMessage.threadId} = ${threadId}
            AND ${ThreadMessage.messageId} = ${messageId}
          ORDER BY ${ThreadMessage.orderIndex}, ${ThreadMessage.createdAt}, ${ThreadMessage.id} LIMIT 1)`
      : sql`${ThreadMessage.createdAt} <= ${through!.toISOString()}::timestamptz`;
    return this.db
      .select({
        message: Message,
        linkedAt: ThreadMessage.createdAt,
        profileId: sql<string | null>`(
          SELECT min(${ProfileMessage.profileId}::text) FROM ${ProfileMessage}
          WHERE ${ProfileMessage.messageId} = ${Message.id} AND ${ProfileMessage.variant} = 'default'
          HAVING count(DISTINCT ${ProfileMessage.profileId}) = 1)`,
      })
      .from(ThreadMessage)
      .innerJoin(Message, eq(Message.id, ThreadMessage.messageId))
      .where(
        and(
          eq(ThreadMessage.threadId, threadId),
          eq(Message.variant, "customer-work"),
          boundary,
          exists(
            this.db
              .select({ id: ChatMessage.id })
              .from(ChatMessage)
              .where(
                and(
                  eq(ChatMessage.chatId, chatId),
                  eq(ChatMessage.messageId, Message.id),
                ),
              ),
          ),
        ),
      )
      .orderBy(
        ThreadMessage.orderIndex,
        ThreadMessage.createdAt,
        ThreadMessage.id,
      );
  }

  async workspaceStaffAuthors(scope: {
    taskId: string;
    chatId: string;
    threadId: string;
  }) {
    const { taskId, chatId, threadId } = scope;
    const variant = "customer-work";
    await trackRepositoryRead(ThreadMessage, this.db, {
      and: [{ column: "threadId", method: "eq", value: threadId }],
    });
    await trackRepositoryRead(ChatMessage, this.db, {
      and: [{ column: "chatId", method: "eq", value: chatId }],
    });
    await trackRepositoryRead(Message, this.db, {
      and: [{ column: "variant", method: "eq", value: variant }],
    });
    await trackRepositoryRead(ProfileMessage, this.db);
    const authors = await this.db
      .selectDistinct({
        sourceSystemId: Message.sourceSystemId,
        staffSubjectId: sql<
          string | null
        >`${Message.metadata}->>'customerWorkStaffSubjectId'`,
        profileId: ProfileMessage.profileId,
      })
      .from(ThreadMessage)
      .innerJoin(Message, eq(Message.id, ThreadMessage.messageId))
      .innerJoin(
        ChatMessage,
        and(
          eq(ChatMessage.messageId, Message.id),
          eq(ChatMessage.chatId, chatId),
        ),
      )
      .innerJoin(
        ProfileMessage,
        and(
          eq(ProfileMessage.messageId, Message.id),
          eq(ProfileMessage.variant, "default"),
        ),
      )
      .where(
        and(
          eq(ThreadMessage.threadId, threadId),
          eq(Message.variant, variant),
          or(
            sql`${Message.metadata}->>'customerWorkStaffSubjectId' is not null`,
            like(
              Message.sourceSystemId,
              `${CRM_WORKSPACE_STAFF_MESSAGE_PREFIX}${taskId}:%`,
            ),
          ),
        ),
      );
    return authors;
  }

  async storeProductCounts(storeIds: string[], costVisibleStoreIds: string[]) {
    await trackRepositoryRead(EcommerceOffer, this.db, {
      and: [{ column: "storeId", method: "inArray", value: storeIds }],
    });
    await trackRepositoryRead(EcommerceProduct, this.db);
    return this.db
      .select({
        storeId: EcommerceOffer.storeId,
        count: countDistinct(EcommerceProduct.id),
      })
      .from(EcommerceOffer)
      .innerJoin(
        EcommerceProduct,
        eq(EcommerceProduct.id, EcommerceOffer.productId),
      )
      .where(
        and(
          inArray(EcommerceOffer.storeId, storeIds),
          or(
            inArray(EcommerceOffer.variant, storeProductOfferVariants(false)),
            and(
              inArray(EcommerceOffer.storeId, costVisibleStoreIds),
              inArray(EcommerceOffer.variant, storeProductOfferVariants(true)),
            ),
          ),
        ),
      )
      .groupBy(EcommerceOffer.storeId);
  }

  private async visibleStoreEmployees(
    storeIds: string[],
    employeeVariants: string[],
  ) {
    await trackRepositoryRead(StoreGrant, this.db, {
      and: [
        {
          column: "ecommerceModuleStoreId",
          method: "inArray",
          value: storeIds,
        },
      ],
    });
    await trackRepositoryRead(StoreGrant, this.db, {
      and: [{ column: "variant", method: "eq", value: "assistant" }],
    });
    await trackRepositoryRead(Table, this.db);
    await trackRepositoryRead(SubjectProfile, this.db);
    await trackRepositoryRead(Profile, this.db);

    const staff = this.db
      .select({
        storeId: StoreGrant.ecommerceModuleStoreId,
        subjectId: StoreGrant.subjectId,
        agent: sql<boolean>`bool_or(${StoreGrant.variant} = 'crm-agent')`.as(
          "agent",
        ),
      })
      .from(StoreGrant)
      .where(
        and(
          inArray(StoreGrant.ecommerceModuleStoreId, storeIds),
          inArray(StoreGrant.variant, employeeVariants),
        ),
      )
      .groupBy(StoreGrant.ecommerceModuleStoreId, StoreGrant.subjectId)
      .as("staff");

    const assistant = this.db
      .select({ id: StoreGrant.id })
      .from(StoreGrant)
      .where(
        and(
          eq(StoreGrant.subjectId, Table.id),
          eq(StoreGrant.variant, "assistant"),
        ),
      );
    const profile = this.db
      .select({
        title: Profile.title,
        subtitle: Profile.subtitle,
        slug: Profile.slug,
        variant: Profile.variant,
        adminTitle: Profile.adminTitle,
        matches: sql<number>`count(*) over ()`.as("matches"),
      })
      .from(SubjectProfile)
      .innerJoin(Profile, eq(Profile.id, SubjectProfile.socialModuleProfileId))
      .where(
        and(
          eq(SubjectProfile.subjectId, Table.id),
          eq(SubjectProfile.variant, "default"),
          sql`(${Profile.variant} = 'artificial-intelligence') = ${staff.agent}`,
        ),
      )
      .orderBy(SubjectProfile.createdAt, SubjectProfile.id)
      .limit(1)
      .as("employee_profile");

    const name = sql<string>`coalesce(nullif(${profile.title}->>'ru', ''), nullif(${profile.title}->>'en', ''), nullif(${profile.adminTitle}, ''), ${Table.slug})`;
    return this.db
      .select({
        storeId: staff.storeId,
        id: Table.id,
        agent: staff.agent,
        name: name.as("employee_name"),
        subjectSlug: sql<string>`${Table.slug}`.as("subject_slug"),
        profileTitle: profile.title,
        profileSubtitle: profile.subtitle,
        profileSlug: profile.slug,
        profileVariant: profile.variant,
      })
      .from(staff)
      .innerJoin(Table, eq(Table.id, staff.subjectId))
      .leftJoinLateral(
        profile,
        or(eq(staff.agent, false), eq(profile.matches, 1)),
      )
      .where(
        or(
          and(
            eq(staff.agent, true),
            eq(Table.variant, "agent"),
            notExists(assistant),
          ),
          and(
            eq(staff.agent, false),
            ne(Table.variant, "agent"),
            sql`${name} <> ''`,
          ),
        ),
      )
      .as("visible_staff");
  }

  async storeEmployeeCounts(storeIds: string[], employeeVariants: string[]) {
    const staff = await this.visibleStoreEmployees(storeIds, employeeVariants);
    return this.db
      .select({ storeId: staff.storeId, count: count() })
      .from(staff)
      .groupBy(staff.storeId);
  }

  async storeEmployees(input: {
    storeId: string;
    employeeVariants: string[];
    offset: number;
    limit: number;
    search?: string;
  }) {
    const staff = await this.visibleStoreEmployees(
      [input.storeId],
      input.employeeVariants,
    );
    const search = input.search?.trim();
    const matches = search
      ? or(
          sql`strpos(lower(${staff.name}), lower(${search})) > 0`,
          sql`strpos(lower(${staff.subjectSlug}), lower(${search})) > 0`,
          sql`strpos(lower(${staff.profileSlug}), lower(${search})) > 0`,
          sql`exists (select 1 from jsonb_each_text(${staff.profileTitle}) as title where strpos(lower(title.value), lower(${search})) > 0)`,
        )
      : undefined;
    const [rows, [summary]] = await Promise.all([
      this.db
        .select()
        .from(staff)
        .where(matches)
        .orderBy(staff.id)
        .limit(input.limit)
        .offset(input.offset),
      this.db.select({ total: count() }).from(staff).where(matches),
    ]);
    const items = rows.map(
      ({
        id,
        name,
        agent,
        profileVariant,
        profileTitle,
        profileSubtitle,
        profileSlug,
      }) => ({
        id,
        name,
        kind: agent ? ("ai" as const) : ("human" as const),
        ...(profileVariant !== null &&
          profileSlug !== null && {
            profile: {
              variant: profileVariant,
              title: profileTitle,
              subtitle: profileSubtitle,
              slug: profileSlug,
            },
          }),
      }),
    );
    const nextOffset = input.offset + items.length;
    return {
      items,
      total: summary.total,
      nextOffset: nextOffset < summary.total ? nextOffset : undefined,
    };
  }

  async lockCatalogDirectoryVersion(
    kind: TStoreCatalogDirectoryKind,
    id: string,
  ) {
    const table = {
      categories: Category,
      "attribute-keys": AttributeKey,
      attributes: Attribute,
    }[kind];
    const [record] = await this.db
      .select({ updatedAt: table.updatedAt })
      .from(table)
      .where(eq(table.id, id))
      .for("update");
    return record?.updatedAt.toISOString();
  }

  private catalogKeyFilter() {
    return and(
      eq(AttributeKey.variant, "default"),
      eq(AttributeKey.type, "feature"),
      inArray(AttributeKey.field, ["string", "number"]),
      notInArray(AttributeKey.slug, reservedCatalogKeySlugs),
      sql`${AttributeKey.slug} !~* ${sensitiveCatalogKeySlugPattern.source}`,
    );
  }

  private catalogSearch(
    search: string | undefined,
    text: SQLWrapper[],
    localized: SQLWrapper[],
  ) {
    if (!search) {
      return undefined;
    }
    return or(
      ...text.map(
        (field) => sql`strpos(lower(${field}), lower(${search})) > 0`,
      ),
      ...localized.map(
        (field) => sql`exists (
        select 1 from jsonb_each_text(${field}) as translation
        where strpos(lower(translation.value), lower(${search})) > 0
      )`,
      ),
    );
  }

  async storeCatalogDirectory(input: {
    kind: TStoreCatalogDirectoryKind;
    storeId: string;
    canReadCosts: boolean;
    offset: number;
    limit: number;
    search?: string;
    ids?: string[];
  }): Promise<{ items: IStoreCatalogDirectoryItem[]; total: number }> {
    const { kind, storeId, ids, search, offset, limit } = input;
    if (ids && !ids.length) {
      return { items: [], total: 0 };
    }
    if (kind !== "attributes") {
      const table = kind === "categories" ? Category : AttributeKey;
      await trackRepositoryRead(table, this.db);
      const visible = and(
        kind === "categories"
          ? eq(Category.variant, "default")
          : this.catalogKeyFilter(),
        ids ? inArray(table.id, ids) : undefined,
        this.catalogSearch(
          search,
          [table.slug, table.adminTitle],
          [table.title],
        ),
      );
      const [items, [row]] = await Promise.all([
        this.db
          .select({
            id: table.id,
            slug: table.slug,
            adminTitle: table.adminTitle,
            title: table.title,
            ...(kind === "attribute-keys" && { field: AttributeKey.field }),
          })
          .from(table)
          .where(visible)
          .orderBy(table.adminTitle, table.id)
          .limit(limit)
          .offset(offset),
        this.db.select({ total: count() }).from(table).where(visible),
      ]);
      return { items, total: row.total };
    }

    for (const table of [
      Attribute,
      AttributeKey,
      KeyAttribute,
      StoreAttribute,
      ProductAttribute,
      OfferAttribute,
      AttributeCurrency,
      EcommerceOffer,
    ]) {
      await trackRepositoryRead(table, this.db);
    }
    const visibleOffer = and(
      eq(EcommerceOffer.storeId, storeId),
      inArray(
        EcommerceOffer.variant,
        storeProductOfferVariants(input.canReadCosts),
      ),
    );
    const inStore = this.db
      .select({ id: StoreAttribute.id })
      .from(StoreAttribute)
      .where(
        and(
          eq(StoreAttribute.attributeId, Attribute.id),
          eq(StoreAttribute.storeId, storeId),
        ),
      );
    const inProduct = this.db
      .select({ id: ProductAttribute.id })
      .from(ProductAttribute)
      .innerJoin(
        EcommerceOffer,
        eq(EcommerceOffer.productId, ProductAttribute.productId),
      )
      .where(and(eq(ProductAttribute.attributeId, Attribute.id), visibleOffer));
    const inOffer = this.db
      .select({ id: OfferAttribute.id })
      .from(OfferAttribute)
      .innerJoin(
        EcommerceOffer,
        eq(EcommerceOffer.id, OfferAttribute.storesToProductsId),
      )
      .where(and(eq(OfferAttribute.attributeId, Attribute.id), visibleOffer));
    const keyCount = this.db
      .select({ total: count() })
      .from(KeyAttribute)
      .where(eq(KeyAttribute.attributeId, Attribute.id));
    const currency = this.db
      .select({ id: AttributeCurrency.id })
      .from(AttributeCurrency)
      .where(eq(AttributeCurrency.attributeId, Attribute.id));
    const visible = and(
      eq(Attribute.variant, "default"),
      this.catalogKeyFilter(),
      sql`(${keyCount}) = 1`,
      notExists(currency),
      or(exists(inStore), exists(inProduct), exists(inOffer)),
      ids ? inArray(Attribute.id, ids) : undefined,
      this.catalogSearch(
        search,
        [
          Attribute.slug,
          Attribute.adminTitle,
          AttributeKey.slug,
          AttributeKey.adminTitle,
          sql`case when ${AttributeKey.field} = 'number' then ${Attribute.number}::text end`,
        ],
        [
          sql`case when ${AttributeKey.field} = 'string' then ${Attribute.string} end`,
          AttributeKey.title,
        ],
      ),
    );
    const entries = this.db
      .select({
        id: Attribute.id,
        slug: Attribute.slug,
        adminTitle: Attribute.adminTitle,
        number: Attribute.number,
        text: Attribute.string,
        field: AttributeKey.field,
        keyId: sql<string>`${AttributeKey.id}`.as("key_id"),
        keyAdminTitle: sql<string>`${AttributeKey.adminTitle}`.as(
          "key_admin_title",
        ),
        keyTranslations: AttributeKey.title,
      })
      .from(Attribute)
      .innerJoin(KeyAttribute, eq(KeyAttribute.attributeId, Attribute.id))
      .innerJoin(AttributeKey, eq(AttributeKey.id, KeyAttribute.attributeKeyId))
      .where(visible)
      .as("directory_attributes");
    const [rows, [row]] = await Promise.all([
      this.db
        .select()
        .from(entries)
        .orderBy(entries.adminTitle, entries.id)
        .limit(limit)
        .offset(offset),
      this.db.select({ total: count() }).from(entries),
    ]);
    const items = rows.map(
      ({ number, text, keyAdminTitle, keyTranslations, ...entry }) => ({
        ...entry,
        keyTitle: keyAdminTitle,
        keyTranslations,
        value: entry.field === "number" ? number : text,
      }),
    );
    return { items, total: row.total };
  }

  storeCatalogProducts(input: IStoreCatalogPage) {
    return this.storeProductPage(input, (visible) =>
      this.db
        .select()
        .from(EcommerceProduct)
        .where(visible)
        .orderBy(EcommerceProduct.id)
        .limit(input.limit)
        .offset(input.offset),
    );
  }

  private async storeProductPage<TItem>(
    input: IStoreCatalogPage,
    readPage: (visible: SQL | undefined) => PromiseLike<TItem[]>,
  ) {
    const { storeId, offerVariants, search } = input;
    await trackRepositoryRead(EcommerceOffer, this.db, {
      and: [{ column: "storeId", method: "eq", value: storeId }],
    });
    await trackRepositoryRead(EcommerceProduct, this.db);

    const belongsToStore = this.db
      .select({ id: EcommerceOffer.id })
      .from(EcommerceOffer)
      .where(
        and(
          eq(EcommerceOffer.productId, EcommerceProduct.id),
          eq(EcommerceOffer.storeId, storeId),
          inArray(EcommerceOffer.variant, offerVariants),
        ),
      );
    const matches = search
      ? or(
          sql`strpos(lower(${EcommerceProduct.slug}), lower(${search})) > 0`,
          sql`strpos(lower(${EcommerceProduct.adminTitle}), lower(${search})) > 0`,
          sql`exists (
            select 1 from jsonb_each_text(${EcommerceProduct.title}) as title
            where strpos(lower(title.value), lower(${search})) > 0
          )`,
        )
      : undefined;
    const visible = and(exists(belongsToStore), matches);
    const [items, [row]] = await Promise.all([
      readPage(visible),
      this.db.select({ total: count() }).from(EcommerceProduct).where(visible),
    ]);
    return { items, total: row.total };
  }

  private placedOrderInStore(storeId: string, productId?: string) {
    const storeOrder = this.db
      .select({ id: EcommerceStoreOrder.id })
      .from(EcommerceStoreOrder)
      .where(
        and(
          eq(EcommerceStoreOrder.storeId, storeId),
          eq(EcommerceStoreOrder.orderId, EcommerceOrder.id),
        ),
      );
    const storeWork = this.db
      .select({ id: CrmTaskOrder.taskId })
      .from(CrmTaskOrder)
      .innerJoin(CrmTaskOffer, eq(CrmTaskOffer.taskId, CrmTaskOrder.taskId))
      .innerJoin(EcommerceOffer, eq(EcommerceOffer.id, CrmTaskOffer.offerId))
      .where(
        and(
          eq(EcommerceOffer.storeId, storeId),
          productId ? eq(EcommerceOffer.productId, productId) : undefined,
          eq(CrmTaskOrder.orderId, EcommerceOrder.id),
        ),
      );

    return and(
      exists(storeOrder),
      or(
        ne(EcommerceOrder.type, "cart"),
        ne(EcommerceOrder.status, "new"),
        exists(storeWork),
      ),
    );
  }

  private async trackStoreOrders(storeId: string) {
    const byStore = {
      and: [{ column: "storeId", method: "eq" as const, value: storeId }],
    };
    await trackRepositoryRead(EcommerceStoreOrder, this.db, byStore);
    await trackRepositoryRead(EcommerceOrder, this.db);
    await trackRepositoryRead(CrmTaskOrder, this.db);
    await trackRepositoryRead(CrmTaskOffer, this.db);
    await trackRepositoryRead(EcommerceOffer, this.db, byStore);
  }

  private async customerTasks(storeId: string) {
    await Promise.all([
      trackRepositoryRead(SubjectTask, this.db),
      trackRepositoryRead(CrmTask, this.db),
      trackRepositoryRead(FunnelTask, this.db),
      trackRepositoryRead(StoreFunnel, this.db, {
        and: [{ column: "storeId", method: "eq", value: storeId }],
      }),
    ]);
    return this.db
      .select({ subjectId: SubjectTask.subjectId, taskId: CrmTask.id })
      .from(SubjectTask)
      .innerJoin(CrmTask, eq(CrmTask.id, SubjectTask.crmModuleTaskId))
      .innerJoin(FunnelTask, eq(FunnelTask.taskId, CrmTask.id))
      .innerJoin(StoreFunnel, eq(StoreFunnel.funnelId, FunnelTask.funnelId))
      .where(
        and(
          eq(SubjectTask.variant, "customer"),
          eq(FunnelTask.variant, "primary"),
          eq(StoreFunnel.storeId, storeId),
          notLike(CrmTask.openingKey, `${STORE_EMPLOYEE_TRAINING_KEY_PREFIX}%`),
        ),
      )
      .as("customer_tasks");
  }

  private async customerOrders(
    storeId: string,
    tasks: Awaited<ReturnType<Repository["customerTasks"]>>,
  ) {
    await trackRepositoryRead(SubjectOrder, this.db);
    const owners = this.db
      .select({ subjectId: SubjectOrder.subjectId, orderId: EcommerceOrder.id })
      .from(SubjectOrder)
      .innerJoin(
        EcommerceOrder,
        eq(EcommerceOrder.id, SubjectOrder.ecommerceModuleOrderId),
      )
      .where(this.placedOrderInStore(storeId));
    const hasOwner = this.db
      .select({ id: SubjectOrder.id })
      .from(SubjectOrder)
      .where(eq(SubjectOrder.ecommerceModuleOrderId, EcommerceOrder.id));
    const taskBuyers = this.db
      .select({ subjectId: tasks.subjectId, orderId: EcommerceOrder.id })
      .from(tasks)
      .innerJoin(CrmTaskOrder, eq(CrmTaskOrder.taskId, tasks.taskId))
      .innerJoin(EcommerceOrder, eq(EcommerceOrder.id, CrmTaskOrder.orderId))
      .where(and(this.placedOrderInStore(storeId), notExists(hasOwner)));
    return owners.union(taskBuyers).as("customer_orders");
  }

  async storeCustomers(input: {
    storeId: string;
    customerId?: string;
    search?: string;
    offset: number;
    limit: number;
  }) {
    const { storeId, customerId, search, offset, limit } = input;
    await Promise.all([
      this.trackStoreOrders(storeId),
      trackRepositoryRead(Table, this.db),
      trackRepositoryRead(SubjectProfile, this.db),
      trackRepositoryRead(Profile, this.db),
    ]);
    const tasks = await this.customerTasks(storeId);
    const orders = await this.customerOrders(storeId, tasks);
    const ids = this.db
      .select({ id: tasks.subjectId })
      .from(tasks)
      .union(this.db.select({ id: orders.subjectId }).from(orders))
      .as("buyers");
    const profile = this.db
      .select({
        title: Profile.title,
        subtitle: Profile.subtitle,
        slug: Profile.slug,
      })
      .from(SubjectProfile)
      .innerJoin(Profile, eq(Profile.id, SubjectProfile.socialModuleProfileId))
      .where(
        and(
          eq(SubjectProfile.subjectId, Table.id),
          inArray(SubjectProfile.variant, ["default", "telegram"]),
        ),
      )
      .orderBy(
        sql`case when ${SubjectProfile.variant} = 'default' then 0 else 1 end`,
        SubjectProfile.createdAt,
        SubjectProfile.id,
      )
      .limit(1)
      .as("buyer_profile");
    const matches = search
      ? or(
          sql`strpos(lower(${Table.slug}),lower(${search})) > 0`,
          sql`strpos(lower(${profile.slug}),lower(${search})) > 0`,
          sql`exists (select 1 from jsonb_each_text(${profile.title}) as t where strpos(lower(t.value),lower(${search})) > 0)`,
        )
      : undefined;
    const buyers = this.db
      .select({
        subjectId: Table.id,
        subjectSlug: sql<string>`${Table.slug}`.as("subject_slug"),
        profileSlug: profile.slug,
        title: profile.title,
        subtitle: profile.subtitle,
      })
      .from(ids)
      .innerJoin(Table, eq(Table.id, ids.id))
      .leftJoinLateral(profile, sql`true`)
      .where(and(customerId ? eq(Table.id, customerId) : undefined, matches))
      .as("store_buyers");
    const orderCounts = this.db
      .select({ subjectId: orders.subjectId, qty: count().as("qty") })
      .from(orders)
      .groupBy(orders.subjectId)
      .as("order_counts");
    const [items, [summary]] = await Promise.all([
      this.db
        .select({
          subjectId: buyers.subjectId,
          subjectSlug: buyers.subjectSlug,
          profileSlug: buyers.profileSlug,
          title: buyers.title,
          subtitle: buyers.subtitle,
          orderCount: sql<number>`coalesce(${orderCounts.qty},0)`.mapWith(
            Number,
          ),
        })
        .from(buyers)
        .leftJoin(orderCounts, eq(orderCounts.subjectId, buyers.subjectId))
        .orderBy(buyers.subjectSlug, buyers.subjectId)
        .offset(offset)
        .limit(limit),
      this.db.select({ total: count() }).from(buyers),
    ]);
    return { items, total: summary.total };
  }

  async storeOrderCount(storeId: string) {
    await this.trackStoreOrders(storeId);
    const [row] = await this.db
      .select({ count: count() })
      .from(EcommerceOrder)
      .where(this.placedOrderInStore(storeId));
    return row.count;
  }

  async storeOrder(storeId: string, orderId: string) {
    await this.trackStoreOrders(storeId);
    const [order] = await this.db
      .select({
        id: EcommerceOrder.id,
        status: EcommerceOrder.status,
        createdAt: EcommerceOrder.createdAt,
      })
      .from(EcommerceOrder)
      .where(
        and(eq(EcommerceOrder.id, orderId), this.placedOrderInStore(storeId)),
      );
    return order;
  }

  async storeOrders(input: {
    customerId?: string;
    storeId: string;
    offset: number;
    limit: number;
    search?: string;
  }) {
    const { storeId, offset, limit, search, customerId } = input;
    await this.trackStoreOrders(storeId);
    let customerScope;
    if (customerId) {
      const tasks = await this.customerTasks(storeId);
      const orders = await this.customerOrders(storeId, tasks);
      customerScope = inArray(
        EcommerceOrder.id,
        this.db
          .select({ id: orders.orderId })
          .from(orders)
          .where(eq(orders.subjectId, customerId)),
      );
    }
    const visible = and(
      this.placedOrderInStore(storeId),
      customerScope,
      search
        ? sql`strpos(${EcommerceOrder.id}::text, lower(${search})) > 0`
        : undefined,
    );
    const [items, [row]] = await Promise.all([
      this.db
        .select({
          id: EcommerceOrder.id,
          type: EcommerceOrder.type,
          status: EcommerceOrder.status,
          createdAt: EcommerceOrder.createdAt,
        })
        .from(EcommerceOrder)
        .where(visible)
        .orderBy(desc(EcommerceOrder.createdAt), desc(EcommerceOrder.id))
        .limit(limit)
        .offset(offset),
      this.db.select({ total: count() }).from(EcommerceOrder).where(visible),
    ]);
    return { items, total: row.total };
  }

  async storeCatalogProductOrders(input: {
    storeId: string;
    productId: string;
    offset: number;
    limit: number;
  }) {
    const { storeId, productId, offset, limit } = input;
    const byStore = {
      and: [{ column: "storeId", method: "eq" as const, value: storeId }],
    };
    const byProduct = {
      and: [{ column: "productId", method: "eq" as const, value: productId }],
    };
    await trackRepositoryRead(EcommerceStoreOrder, this.db);
    await trackRepositoryRead(EcommerceOrderLine, this.db, byProduct);
    await trackRepositoryRead(OrderLineOffer, this.db);
    await trackRepositoryRead(EcommerceOffer, this.db, byStore);
    await trackRepositoryRead(EcommerceOrder, this.db);
    await trackRepositoryRead(CrmTaskOrder, this.db);
    await trackRepositoryRead(CrmTaskOffer, this.db);

    const otherStoreOrder = this.db
      .select({ id: EcommerceStoreOrder.id })
      .from(EcommerceStoreOrder)
      .where(
        and(
          ne(EcommerceStoreOrder.storeId, storeId),
          eq(EcommerceStoreOrder.orderId, EcommerceOrder.id),
        ),
      );
    const selectedOffers = this.db
      .selectDistinct({
        lineId: OrderLineOffer.orderLineId,
        offerId: OrderLineOffer.offerId,
      })
      .from(OrderLineOffer)
      .where(eq(OrderLineOffer.variant, "selected"))
      .as("selected_offers");
    const orders = await this.db
      .select({
        id: EcommerceOrder.id,
        type: EcommerceOrder.type,
        status: EcommerceOrder.status,
        createdAt: EcommerceOrder.createdAt,
        quantity: sum(EcommerceOrderLine.quantity).mapWith(Number),
      })
      .from(EcommerceOrder)
      .innerJoin(
        EcommerceOrderLine,
        eq(EcommerceOrderLine.orderId, EcommerceOrder.id),
      )
      .leftJoin(
        selectedOffers,
        eq(selectedOffers.lineId, EcommerceOrderLine.id),
      )
      .leftJoin(EcommerceOffer, eq(EcommerceOffer.id, selectedOffers.offerId))
      .where(
        and(
          this.placedOrderInStore(storeId, productId),
          eq(EcommerceOrderLine.productId, productId),
          or(
            eq(EcommerceOffer.storeId, storeId),
            and(isNull(selectedOffers.offerId), notExists(otherStoreOrder)),
          ),
        ),
      )
      .groupBy(EcommerceOrder.id)
      .orderBy(desc(EcommerceOrder.createdAt), desc(EcommerceOrder.id))
      .limit(limit)
      .offset(offset);
    return orders;
  }

  private canReadSupportThread(subjectId: string | typeof Table.id) {
    const customer = this.db
      .select({ id: SubjectTask.id })
      .from(SubjectTask)
      .where(
        and(
          eq(SubjectTask.crmModuleTaskId, CrmTask.id),
          eq(SubjectTask.subjectId, subjectId),
          eq(SubjectTask.variant, "customer"),
        ),
      );
    const storeOwner = this.db
      .select({ id: StoreGrant.id })
      .from(FunnelTask)
      .innerJoin(StoreFunnel, eq(StoreFunnel.funnelId, FunnelTask.funnelId))
      .innerJoin(
        StoreGrant,
        and(
          eq(StoreGrant.ecommerceModuleStoreId, StoreFunnel.storeId),
          eq(StoreGrant.variant, "owner"),
          eq(StoreGrant.subjectId, subjectId),
        ),
      )
      .where(
        and(
          eq(FunnelTask.taskId, CrmTask.id),
          eq(FunnelTask.variant, "primary"),
        ),
      );
    return exists(
      this.db
        .select({ id: SocialThread.id })
        .from(SocialThread)
        .innerJoin(ChatTask, eq(ChatTask.chatId, ChatThread.chatId))
        .innerJoin(
          CrmTask,
          and(
            eq(CrmTask.id, ChatTask.crmModuleTaskId),
            sql`${CrmTask.id}::text = ${SocialThread.metadata}->>'orderSupportTaskId'`,
          ),
        )
        .where(
          and(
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

  private visibleChatThread(subjectId: string | typeof Table.id) {
    return or(
      ne(ChatThread.variant, ORDER_SUPPORT_THREAD_VARIANT),
      this.canReadSupportThread(subjectId),
    );
  }

  async threadPresenceMembers(
    input: Omit<ISocialReadScope, "messageId">,
    allowedProfiles?: string[],
  ) {
    const rows = await this.db
      .selectDistinct({ subjectId: Table.id, profileId: Profile.id })
      .from(ChatThread)
      .innerJoin(SocialChat, eq(SocialChat.id, ChatThread.chatId))
      .innerJoin(SocialThread, eq(SocialThread.id, ChatThread.threadId))
      .innerJoin(ProfileChat, eq(ProfileChat.chatId, ChatThread.chatId))
      .innerJoin(Profile, eq(Profile.id, ProfileChat.profileId))
      .innerJoin(
        SubjectProfile,
        eq(SubjectProfile.socialModuleProfileId, Profile.id),
      )
      .innerJoin(Table, eq(Table.id, SubjectProfile.subjectId))
      .where(
        and(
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
  private includesChatHistory() {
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
              eq(RecordRolePermission.permissionId, RecordPermission.id),
            )
            .innerJoin(
              RecordSubjectRole,
              eq(RecordSubjectRole.roleId, RecordRolePermission.roleId),
            )
            .where(
              and(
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

  private async trackChatHistoryAccess({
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
        eq(SubjectProfile.socialModuleProfileId, ProfileChat.profileId),
      )
      .where(
        and(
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
    if (
      !truncated &&
      !members.some((member) => member.variant === INVITED_CHAT_MEMBER_VARIANT)
    ) {
      return;
    }
    // Only invited members consult an exact history grant. Keep tracking
    // grants even when none match yet, including replacement on rejoin.
    await Promise.all([
      trackRepositoryRead(RecordSubjectRole, this.db, subjectFilter),
      trackRepositoryRead(RecordRolePermission, this.db),
      trackRepositoryRead(RecordPermission, this.db),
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
      .innerJoin(Profile, eq(Profile.id, ProfileChat.profileId))
      .innerJoin(
        SubjectProfile,
        eq(SubjectProfile.socialModuleProfileId, ProfileChat.profileId),
      )
      .where(
        and(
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

  private visibleChatHistory(subjectId: string, profileId?: string) {
    return or(
      exists(
        this.db
          .select({ id: SocialChat.id })
          .from(SocialChat)
          .where(
            and(
              eq(SocialChat.id, ChatMessage.chatId),
              notInArray(SocialChat.variant, ["default", "hidden"]),
            ),
          ),
      ),
      exists(
        this.db
          .select({ id: ProfileChat.id })
          .from(ProfileChat)
          .innerJoin(Profile, eq(Profile.id, ProfileChat.profileId))
          .innerJoin(
            SubjectProfile,
            eq(SubjectProfile.socialModuleProfileId, ProfileChat.profileId),
          )
          .where(
            and(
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
    const [row] = await this.db
      .select({
        time: sql<number>`floor(extract(epoch from greatest(
        clock_timestamp() at time zone 'UTC',
        max(${other.createdAt}) + interval '1 millisecond'
      )) * 1000)`,
      })
      .from(other)
      .where(eq(other.chatId, chatId));
    return new Date(Number(row.time));
  }

  async socialThreadActivity(scope: ISocialActivityScope) {
    if (!scope.chatIds.length || scope.threadIds?.length === 0) {
      return [];
    }

    return withConsistencySnapshot(() => this.readThreadActivity(scope));
  }

  private async trackThreadActivity(scope: ISocialActivityScope) {
    if (!consistencyContext.getStore()?.complete) {
      return;
    }
    const { subjectId, chatIds, threadIds } = scope;
    const chatFilter = {
      and: [{ column: "chatId", method: "inArray" as const, value: chatIds }],
    };
    await Promise.all([
      this.trackChatHistoryAccess(scope),
      trackRepositoryRead(Table, this.db, {
        and: [{ column: "id", method: "eq", value: subjectId }],
      }),
      trackRepositoryRead(ChatThread, this.db, chatFilter),
      trackRepositoryRead(ChatMessage, this.db, chatFilter),
      trackRepositoryRead(ChatTask, this.db, chatFilter),
    ]);

    // Track the parent first, including empty threads. Read only a bounded
    // number of link IDs, without filtering out hidden or unread messages.
    const source = threadIds ? ThreadMessage : ChatMessage;
    if (threadIds) {
      await trackRepositoryRead(ThreadMessage, this.db, {
        and: [{ column: "threadId", method: "inArray", value: threadIds }],
      });
    }
    const links = await this.db
      .select({ messageId: source.messageId })
      .from(source)
      .where(
        threadIds
          ? inArray(ThreadMessage.threadId, threadIds)
          : inArray(ChatMessage.chatId, chatIds),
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

    // The additional authorization graph only participates in the support
    // branch of visibleChatThread. ChatThread covers a change of variant.
    const [support] = await this.db
      .select({ id: ChatThread.id })
      .from(ChatThread)
      .where(
        and(
          inArray(ChatThread.chatId, chatIds),
          threadIds ? inArray(ChatThread.threadId, threadIds) : undefined,
          eq(ChatThread.variant, ORDER_SUPPORT_THREAD_VARIANT),
        ),
      )
      .limit(1);
    if (!support) {
      return;
    }
    await Promise.all([
      trackRepositoryRead(
        SocialThread,
        this.db,
        threadIds
          ? { and: [{ column: "id", method: "inArray", value: threadIds }] }
          : undefined,
      ),
      trackRepositoryRead(CrmTask, this.db),
      trackRepositoryRead(SubjectTask, this.db, {
        and: [{ column: "subjectId", method: "eq", value: subjectId }],
      }),
      trackRepositoryRead(FunnelTask, this.db),
      trackRepositoryRead(StoreFunnel, this.db),
      trackRepositoryRead(StoreGrant, this.db, {
        and: [{ column: "subjectId", method: "eq", value: subjectId }],
      }),
    ]);
  }

  private async readThreadActivity(scope: ISocialActivityScope) {
    await this.trackThreadActivity(scope);
    const { subjectId, profileId, chatIds, threadIds } = scope;
    const visibility = await this.recordVisibility(subjectId);
    const unread = sql`EXISTS (
      SELECT 1 FROM ${SubjectProfile}
      JOIN ${ProfileChat} ON ${ProfileChat.profileId} = ${SubjectProfile.socialModuleProfileId}
        AND ${ProfileChat.chatId} = ${ChatThread.chatId} AND ${ProfileChat.variant} <> 'hidden'
      WHERE ${SubjectProfile.subjectId} = ${subjectId} AND ${SubjectProfile.variant} = 'default'
        ${profileId ? sql`AND ${SubjectProfile.socialModuleProfileId} = ${profileId}` : sql``}
        AND NOT EXISTS (
          SELECT 1 FROM ${ProfileMessage}
          WHERE ${ProfileMessage.messageId} = ${Message.id}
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
            JOIN ${ProfileChat} ON ${ProfileChat.profileId} = ${ProfileMessage.profileId}
              AND ${ProfileChat.chatId} = ${ChatThread.chatId}
            WHERE ${ProfileMessage.messageId} = ${Message.id} AND ${ProfileMessage.variant} = 'default'
            ORDER BY ${ProfileMessage.createdAt}, ${ProfileMessage.id} LIMIT 1
          )`,
          lastMessageHasFiles: sql<boolean>`CASE WHEN ${Message.variant} = 'customer-work' THEN
            coalesce(${Message.metadata}->'customerWorkAttachments'->0, ${Message.metadata}->'customerWorkMedia') IS NOT NULL
            ELSE EXISTS (SELECT 1 FROM ${MessageFile} WHERE ${MessageFile.messageId} = ${Message.id}) END`,
        }),
        unreadCount: sql<number>`(count(*) FILTER (WHERE ${unread}
          AND ${Message.createdAt} > ${Table.socialThreadReadsSince}) OVER (PARTITION BY ${ChatThread.chatId}, ${ChatThread.threadId}))::integer`,
      })
      .from(ChatThread)
      .innerJoin(ThreadMessage, eq(ThreadMessage.threadId, ChatThread.threadId))
      .innerJoin(Message, eq(Message.id, ThreadMessage.messageId))
      .innerJoin(
        ChatMessage,
        and(
          eq(ChatMessage.chatId, ChatThread.chatId),
          eq(ChatMessage.messageId, Message.id),
        ),
      )
      .innerJoin(Table, eq(Table.id, subjectId))
      .where(
        and(
          inArray(ChatThread.chatId, chatIds),
          this.visibleChatHistory(subjectId, profileId),
          this.chatMessageVisibility(subjectId, visibility),
          ne(Message.variant, "hidden"),
          ne(ThreadMessage.variant, "hidden"),
          ne(ChatMessage.variant, "hidden"),
          ne(ChatThread.variant, "hidden"),
          threadIds ? inArray(ChatThread.threadId, threadIds) : undefined,
          this.visibleChatThread(subjectId),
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
        .innerJoin(CrmTask, eq(CrmTask.id, SubjectTask.crmModuleTaskId))
        .innerJoin(
          ChatTask,
          and(
            eq(ChatTask.crmModuleTaskId, CrmTask.id),
            eq(ChatTask.chatId, ProfileChat.chatId),
          ),
        )
        .where(
          and(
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

  private readableProfiles(
    {
      subjectId,
      profileId,
      chatId,
      threadId,
      messageId,
    }: Omit<ISocialReadScope, "messageId"> & { messageId: string | string[] },
    visibility: Awaited<ReturnType<Repository["recordVisibility"]>>,
    notification?: INotificationRead,
  ) {
    const authorizedTask = notification?.task;
    return this.db
      .select({ profileId: ProfileChat.profileId, messageId: Message.id })
      .from(ProfileChat)
      .innerJoin(
        SubjectProfile,
        eq(SubjectProfile.socialModuleProfileId, ProfileChat.profileId),
      )
      .innerJoin(Table, eq(Table.id, SubjectProfile.subjectId))
      .innerJoin(ChatThread, eq(ChatThread.chatId, ProfileChat.chatId))
      .innerJoin(ThreadMessage, eq(ThreadMessage.threadId, ChatThread.threadId))
      .innerJoin(Message, eq(Message.id, ThreadMessage.messageId))
      .innerJoin(
        ChatMessage,
        and(
          eq(ChatMessage.chatId, ProfileChat.chatId),
          eq(ChatMessage.messageId, Message.id),
        ),
      )
      .where(
        and(
          eq(Table.id, subjectId),
          this.chatMessageVisibility(subjectId, visibility),
          notification
            ? inArray(SubjectProfile.variant, ["default", "telegram"])
            : eq(SubjectProfile.variant, "default"),
          eq(ProfileChat.chatId, chatId),
          ne(ProfileChat.variant, "hidden"),
          or(
            ne(ProfileChat.variant, INVITED_CHAT_MEMBER_VARIANT),
            sql`${ChatMessage.createdAt} > ${ProfileChat.createdAt}`,
            this.includesChatHistory(),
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
                  eq(SocialThread.id, ChatThread.threadId),
                  ne(SocialThread.variant, "hidden"),
                ),
              ),
          ),
          this.visibleChatThread(subjectId),
          notification &&
            and(
              notInArray(Table.variant, ["agent", "hidden"]),
              exists(
                this.db
                  .select({ id: Profile.id })
                  .from(Profile)
                  .where(
                    and(
                      eq(Profile.id, ProfileChat.profileId),
                      notInArray(Profile.variant, [
                        "artificial-intelligence",
                        "agent",
                        "hidden",
                      ]),
                    ),
                  ),
              ),
              sql`${ProfileChat.createdAt} <= ${notification.cutoff}::timestamp`,
              sql`${SubjectProfile.createdAt} <= ${notification.cutoff}::timestamp`,
              sql`${Message.createdAt} > ${Table.socialThreadReadsSince}`,
              notExists(
                this.db
                  .select({ id: ProfileMessage.id })
                  .from(ProfileMessage)
                  .where(
                    and(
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
    const visibility = await this.recordVisibility(input.subjectId);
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
    const visibility = await this.recordVisibility(input.subjectId);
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
    const visibility = await this.recordVisibility(input.subjectId);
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

  async storefrontSelection(
    subjectId: string,
    storeId: string,
    channel: string,
  ) {
    const [subject] = await this.db
      .select({ selections: Table.agentServicesSelections })
      .from(Table)
      .where(eq(Table.id, subjectId));
    return subject?.selections[`${storeId}/${channel}`];
  }

  async selectStorefrontConversation(
    subjectId: string,
    storeId: string,
    channel: string,
    taskId?: string,
  ) {
    const selections = Table.agentServicesSelections;
    const key = `${storeId}/${channel}`;
    const next = taskId
      ? sql`jsonb_set(${selections}, ARRAY[${key}]::text[], to_jsonb(${taskId}::text))`
      : sql`${selections} - ${key}`;
    await this.db
      .update(Table)
      .set({ agentServicesSelections: next })
      .where(eq(Table.id, subjectId));
  }

  withArticleFileLock<T>(
    keys: string[],
    operation: () => Promise<T>,
    savepoint = false,
  ) {
    return this.withScopedLocks(
      "rbac.blog-private-files",
      keys,
      operation,
      savepoint,
    );
  }

  withCatalogLock<T>(keys: string[], operation: () => Promise<T>): Promise<T> {
    return this.withScopedLocks("rbac.catalog", keys, operation);
  }

  withChatSettingsLock<T>(chatId: string, operation: () => Promise<T>) {
    return this.withScopedLocks("rbac.chat-settings", [chatId], operation);
  }

  withTelegramTopicLock<T>(scope: string, operation: () => Promise<T>) {
    return this.withScopedLocks("rbac.telegram-topic", [scope], operation);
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
            eq(ThreadMessage.messageId, Message.id),
            eq(ThreadMessage.threadId, threadId),
          ),
        ),
    );
    const [existing] = await this.db
      .select({ id: Message.id, inThread: sql<boolean>`${inThread}` })
      .from(Message)
      .innerJoin(ChatMessage, eq(ChatMessage.messageId, Message.id))
      .where(
        and(
          eq(ChatMessage.chatId, chatId),
          eq(Message.sourceSystemId, sourceId),
        ),
      )
      .orderBy(desc(inThread), Message.createdAt, Message.id)
      .limit(1);
    return existing;
  }

  withStoreEmployeeLock<T>(actorId: string, operation: () => Promise<T>) {
    return this.withScopedLocks("rbac.store-employee", [actorId], operation);
  }

  withWalletLocks<T>(
    keys: string[],
    operation: () => Promise<T>,
    savepoint = false,
  ): Promise<T> {
    return this.withScopedLocks("rbac.wallet", keys, operation, savepoint);
  }

  withAuthenticationLocks<T>(keys: string[], operation: () => Promise<T>) {
    return this.withScopedLocks("rbac.authentication", keys, operation);
  }

  private withScopedLocks<T>(
    namespace: string,
    keys: string[],
    operation: () => Promise<T>,
    savepoint = false,
  ): Promise<T> {
    const run = async () => {
      for (const key of [...new Set(keys)].sort()) {
        await this.db.execute(
          sql`SELECT pg_advisory_xact_lock(hashtext(${`${namespace}:${key}`}))`,
        );
      }
      return operation();
    };
    if (consistencyContext.getStore()?.database && !savepoint) {
      return run();
    }
    return withConsistencyTransaction(this.db, run);
  }

  async purchaseRetentionCandidates(input: {
    type: string;
    settled: string[];
    inactiveBefore: Date;
    limit: number;
    id?: string;
  }) {
    for (const table of [
      Action,
      EcommerceOrder,
      OrderIntent,
      PaymentIntent,
      IntentInvoice,
      Invoice,
    ]) {
      await trackRepositoryRead(table, this.db);
    }
    const unresolved = this.db
      .select({ id: OrderIntent.id })
      .from(OrderIntent)
      .innerJoin(
        PaymentIntent,
        eq(PaymentIntent.id, OrderIntent.billingModulePaymentIntentId),
      )
      .leftJoin(
        IntentInvoice,
        eq(IntentInvoice.paymentIntentId, PaymentIntent.id),
      )
      .leftJoin(Invoice, eq(Invoice.id, IntentInvoice.invoiceId))
      .where(
        and(
          eq(OrderIntent.orderId, EcommerceOrder.id),
          or(
            notInArray(PaymentIntent.status, [
              "succeeded",
              "failed",
              "canceled",
            ]),
            inArray(Invoice.status, ["open", "draft"]),
          ),
        ),
      );
    return this.db
      .select({
        id: Action.id,
        orderId: EcommerceOrder.id,
        status: EcommerceOrder.status,
      })
      .from(Action)
      .leftJoin(
        EcommerceOrder,
        sql`${EcommerceOrder.id}::text = ${Action.payload}->>'ecommerceModuleOrderId'`,
      )
      .where(
        and(
          eq(Action.variant, operationVariant),
          eq(sql`${Action.payload}->>'type'`, input.type),
          isNull(Action.expiresAt),
          input.id ? eq(Action.id, input.id) : undefined,
          or(
            isNull(EcommerceOrder.id),
            inArray(EcommerceOrder.status, input.settled),
            and(
              lte(Action.updatedAt, input.inactiveBefore),
              lte(EcommerceOrder.updatedAt, input.inactiveBefore),
            ),
          ),
          notExists(unresolved),
        ),
      )
      .orderBy(Action.updatedAt, Action.id)
      .limit(input.limit);
  }

  withSubjectLock<T>(
    scope: { subjectId: string; savepoint?: boolean },
    operation: () => Promise<T>,
  ): Promise<T> {
    const run = async () => {
      await this.db.execute(
        sql`SELECT pg_advisory_xact_lock(hashtext(${`rbac.order-delivery.subject:${scope.subjectId}`}))`,
      );
      return operation();
    };
    if (consistencyContext.getStore()?.database && !scope.savepoint) {
      return run();
    }
    return withConsistencyTransaction(this.db, run);
  }

  async tryLockDeliverySubject(subjectId: string) {
    if (!consistencyContext.getStore()?.database) {
      throw new Error("Order delivery lock requires an owner transaction");
    }
    const [row] = await this.db.execute<{ locked: boolean }>(
      sql`SELECT pg_try_advisory_xact_lock(hashtext(${`rbac.order-delivery.subject:${subjectId}`})) AS locked`,
    );
    return row.locked;
  }

  async lockOrderDelivery(scope: { subjectId: string; orderId: string }) {
    if (!consistencyContext.getStore()?.database)
      throw new Error("Order delivery lock requires an owner transaction");
    await this.db.execute(
      sql`SELECT pg_advisory_xact_lock(hashtext(${`rbac.order-delivery.subject:${scope.subjectId}`}))`,
    );
    await this.db.execute(
      sql`SELECT pg_advisory_xact_lock(hashtext(${`rbac.order-delivery.order:${scope.orderId}`}))`,
    );
  }

  async lockCartGuest(subjectId: string) {
    if (!consistencyContext.getStore()?.database) {
      throw new Error("Guest cart lock requires a subject transaction");
    }
    // Identity links reference this row. Registration and logout must serialize
    // with the guest check and ownership changes in the same transaction.
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "id", method: "eq", value: subjectId }],
    });
    const [guest] = await this.db
      .select({
        variant: Table.variant,
        tokensValidAfter: Table.tokensValidAfter,
      })
      .from(Table)
      .where(eq(Table.id, subjectId))
      .for("update");
    return guest;
  }

  withOrderDelivery<T>(
    scope: { subjectId: string; orderId: string },
    operation: () => Promise<T>,
  ) {
    return this.withSubjectLock(scope, async () => {
      await this.lockOrderDelivery(scope);
      return operation();
    });
  }
}
