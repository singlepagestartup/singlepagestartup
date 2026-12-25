import { alias, type PgColumn, type PgTable } from "drizzle-orm/pg-core";
import { Table as RecordPermission } from "@sps/rbac/models/permission/backend/repository/database";
import { Table as RecordRole } from "@sps/rbac/models/role/backend/repository/database";
import { Table as RecordRolePermission } from "@sps/rbac/relations/roles-to-permissions/backend/repository/database";
import { Table as RecordSubjectRole } from "@sps/rbac/relations/subjects-to-roles/backend/repository/database";
import {
  activeRecord,
  consistencyContext,
  recordTableForRoute,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import { CONSISTENCY_MAX_DEPENDENCIES } from "@sps/shared-utils";
import { Table } from "@sps/rbac/models/subject/backend/repository/database";
import { Table as Message } from "@sps/social/models/message/backend/repository/database";
import { route as messageRoute } from "@sps/social/models/message/sdk/model";
import { Table as SocialChat } from "@sps/social/models/chat/backend/repository/database";
import { route as chatRoute } from "@sps/social/models/chat/sdk/model";
import { Table as ChatThread } from "@sps/social/relations/chats-to-threads/backend/repository/database";
import { route as chatThreadRoute } from "@sps/social/relations/chats-to-threads/sdk/model";
import { Table as ChatMessage } from "@sps/social/relations/chats-to-messages/backend/repository/database";
import { route as chatMessageRoute } from "@sps/social/relations/chats-to-messages/sdk/model";
import { route as threadMessageRoute } from "@sps/social/relations/threads-to-messages/sdk/model";
import { route as threadRoute } from "@sps/social/models/thread/sdk/model";
import { Table as ThreadMessage } from "@sps/social/relations/threads-to-messages/backend/repository/database";
import {
  and,
  eq,
  gt,
  exists,
  inArray,
  isNull,
  ne,
  notExists,
  type SQL,
  type SQLWrapper,
  or,
  sql,
} from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

export class VisibilityQueries {
  constructor(private readonly db: PostgresJsDatabase<any>) {}

  async trackLinkedIds(
    source: PgTable,
    key: PgColumn,
    where: SQL | undefined,
    target: PgTable,
  ) {
    if (!consistencyContext.getStore()?.complete) return;
    const ids = await this.db
      .selectDistinct({ id: key })
      .from(source)
      .where(where)
      .limit(CONSISTENCY_MAX_DEPENDENCIES);
    await trackRepositoryRead(
      target,
      this.db,
      ids.length === CONSISTENCY_MAX_DEPENDENCIES
        ? undefined
        : {
            and: [
              {
                column: "id",
                method: "inArray",
                value: ids.map(({ id }) => String(id)),
              },
            ],
          },
    );
  }

  async trackRoleAssignments(subjectId?: string) {
    await Promise.all([
      // Historical bindings also keep permissions private. Only the caller's
      // own roles can turn these bindings into an effective grant.
      trackRepositoryRead(RecordRolePermission, this.db),
      ...(subjectId
        ? [
            trackRepositoryRead(RecordSubjectRole, this.db, {
              and: [{ column: "subjectId", method: "eq", value: subjectId }],
            }),
            trackRepositoryRead(Table, this.db, {
              and: [{ column: "id", method: "eq", value: subjectId }],
            }),
          ]
        : []),
    ]);
    if (subjectId)
      await this.trackLinkedIds(
        RecordSubjectRole,
        RecordSubjectRole.roleId,
        and(
          isNull(RecordSubjectRole.deletedAt),
          eq(RecordSubjectRole.subjectId, subjectId),
        ),
        RecordRole,
      );
  }

  async recordVisibility(subjectId?: string) {
    await Promise.all([
      trackRepositoryRead(RecordPermission, this.db),
      this.trackRoleAssignments(subjectId),
    ]);
    const permission = alias(RecordPermission, "visible_permission");
    const roleGrant = alias(RecordRolePermission, "visible_role_grant");
    const subjectRole = alias(RecordSubjectRole, "visible_subject_role");
    const role = alias(RecordRole, "visible_role");
    const subject = alias(Table, "visible_subject");
    const exactPermission = alias(RecordPermission, "exact_permission");
    // Historical restrictions still prevent a private permission becoming public.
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
            .innerJoin(
              role,
              and(eq(role.id, subjectRole.roleId), activeRecord(role)),
            )
            .innerJoin(
              subject,
              and(eq(subject.id, subjectRole.subjectId), activeRecord(subject)),
            )
            .where(
              and(
                activeRecord(roleGrant),
                activeRecord(subjectRole),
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
        privateGrant?: boolean;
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
      const readable =
        options.requireRole || options.privateGrant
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
              activeRecord(permission),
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
    const currentPaths: (SQL | undefined)[] = [];
    for (const collection of collections) {
      const target = recordTableForRoute(collection);
      let active;
      if (target) {
        await trackRepositoryRead(target, this.db, {
          and: [
            {
              column: "id",
              method: "inArray",
              value: records
                .filter((row) => row.collection === collection)
                .map((row) => row.id),
            },
          ],
        });
        active = exists(
          this.db
            .select({ id: target.id })
            .from(target)
            .where(
              and(eq(target.id, sql`candidate.id::uuid`), activeRecord(target)),
            ),
        );
      }
      currentPaths.push(
        and(
          eq(sql`candidate.collection`, collection),
          visibility(collection, sql`candidate.id`),
          active,
        ),
      );
    }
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
      .where(or(...currentPaths));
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
        and(
          activeRecord(SocialChat),
          inArray(SocialChat.id, ids),
          visibility(chatRoute, SocialChat.id),
        ),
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
            trackRepositoryRead(ChatThread, this.db, {
              and: [{ column: "chatId", method: "eq", value: scope.chatId }],
            }),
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
              and(
                activeRecord(ChatThread),
                eq(ChatThread.threadId, ThreadMessage.threadId),
              ),
            )
            .where(
              and(
                activeRecord(ThreadMessage),
                ne(ThreadMessage.variant, "hidden"),
                ne(ChatThread.variant, "hidden"),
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
      .innerJoin(
        ChatMessage,
        and(activeRecord(ChatMessage), eq(ChatMessage.messageId, Message.id)),
      )
      .where(
        and(
          activeRecord(Message),
          ne(Message.variant, "hidden"),
          ne(ChatMessage.variant, "hidden"),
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
}
