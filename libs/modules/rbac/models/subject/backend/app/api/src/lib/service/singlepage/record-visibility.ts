import type { Service as Subject } from "./index";

import { trackLinkedProjection } from "@sps/shared-backend-api";
import { route as messageRoute } from "@sps/social/models/message/sdk/model";
import { route as chatRoute } from "@sps/social/models/chat/sdk/model";
import { route as chatThreadRoute } from "@sps/social/relations/chats-to-threads/sdk/model";
import { route as chatMessageRoute } from "@sps/social/relations/chats-to-messages/sdk/model";
import { route as threadMessageRoute } from "@sps/social/relations/threads-to-messages/sdk/model";
import { route as threadRoute } from "@sps/social/models/thread/sdk/model";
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

export class Service {
  private readonly sources;
  constructor(protected readonly subject: Subject) {
    this.sources = {
      recordPermission: subject.module.role.module.permission.readProjection(
        "record_permission_records",
      ),
      recordRole: subject.module.role.readProjection("record_role_records"),
      recordRolePermission:
        subject.module.role.module.rolesToPermissions.readProjection(
          "record_role_permission_records",
        ),
      recordSubjectRole: subject.module.subjectsToRoles.readProjection(
        "record_subject_role_records",
      ),
      actor: subject.readProjection("actor_records"),
      message: subject.modules.social.message.readProjection("message_records"),
      socialChat: subject.modules.social.chat.readProjection(
        "social_chat_records",
      ),
      chatThread: subject.modules.social.chatsToThreads.readProjection(
        "chat_thread_records",
      ),
      chatMessage: subject.modules.social.chatsToMessages.readProjection(
        "chat_message_records",
      ),
      threadMessage: subject.modules.social.threadsToMessages.readProjection(
        "thread_message_records",
      ),
    };
  }

  async trackRoleAssignments(subjectId?: string) {
    await Promise.all([
      // Historical bindings also keep permissions private. Only the caller's
      // own roles can turn these bindings into an effective grant.
      this.sources.recordRolePermission.track(),
      ...(subjectId
        ? [
            this.sources.recordSubjectRole.track({
              and: [{ column: "subjectId", method: "eq", value: subjectId }],
            }),
            this.sources.actor.track({
              and: [{ column: "id", method: "eq", value: subjectId }],
            }),
          ]
        : []),
    ]);
    if (subjectId)
      await trackLinkedProjection(
        this.subject.readQueries,
        this.sources.recordSubjectRole.records,
        this.sources.recordSubjectRole.records.roleId,
        and(
          isNull(this.sources.recordSubjectRole.records.deletedAt),
          eq(this.sources.recordSubjectRole.records.subjectId, subjectId),
        ),
        this.sources.recordRole,
      );
  }

  async recordVisibility(subjectId?: string) {
    await Promise.all([
      this.sources.recordPermission.track(),
      this.trackRoleAssignments(subjectId),
    ]);
    const permission = this.sources.recordPermission.records;
    const roleGrant = this.sources.recordRolePermission.records;
    const subjectRole = this.sources.recordSubjectRole.records;
    const role = this.sources.recordRole.records;
    const subject = this.sources.actor.records;
    const exactSource =
      this.subject.module.role.module.permission.restrictionHistory(
        "exact_permission",
      );
    const restrictionSource =
      this.subject.module.role.module.rolesToPermissions.restrictionHistory(
        "stored_restriction",
      );
    await Promise.all([exactSource.track(), restrictionSource.track()]);
    const exactPermission = exactSource.records;
    const restriction = restrictionSource.records;
    // Historical restrictions still prevent a private permission becoming public.
    const attached = this.subject.readQueries
      .select({ id: restriction.id })
      .from(restriction)
      .where(eq(restriction.permissionId, permission.id));
    const own = subjectId
      ? exists(
          this.subject.readQueries
            .select({ id: roleGrant.id })
            .from(roleGrant)
            .innerJoin(subjectRole, eq(subjectRole.roleId, roleGrant.roleId))
            .innerJoin(role, and(eq(role.id, subjectRole.roleId)))
            .innerJoin(subject, and(eq(subject.id, subjectRole.subjectId)))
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
            this.subject.readQueries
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
        this.subject.readQueries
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
      const active = await this.subject.recordPresence(
        collection,
        records
          .filter((record) => record.collection === collection)
          .map((record) => record.id),
        sql`candidate.id::uuid`,
      );
      currentPaths.push(
        and(
          eq(sql`candidate.collection`, collection),
          visibility(collection, sql`candidate.id`),
          active,
        ),
      );
    }
    const rows = await this.subject.readQueries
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
    await this.sources.socialChat.track({
      and: [{ column: "id", method: "inArray", value: ids }],
    });
    const rows = await this.subject.readQueries
      .select({ id: this.sources.socialChat.records.id })
      .from(this.sources.socialChat.records)
      .where(
        and(
          inArray(this.sources.socialChat.records.id, ids),
          visibility(chatRoute, this.sources.socialChat.records.id),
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
      this.sources.chatMessage.track({
        and: [{ column: "chatId", method: "eq", value: scope.chatId }],
      }),
      this.sources.message.track({
        and: [{ column: "id", method: "inArray", value: ids }],
      }),
      ...(scope.threadId
        ? [
            this.sources.chatThread.track({
              and: [{ column: "chatId", method: "eq", value: scope.chatId }],
            }),
            this.sources.threadMessage.track({
              and: [
                { column: "threadId", method: "eq", value: scope.threadId },
              ],
            }),
          ]
        : []),
    ]);
    const thread = scope.threadId
      ? exists(
          this.subject.readQueries
            .select({ id: this.sources.threadMessage.records.id })
            .from(this.sources.threadMessage.records)
            .innerJoin(
              this.sources.chatThread.records,
              and(
                eq(
                  this.sources.chatThread.records.threadId,
                  this.sources.threadMessage.records.threadId,
                ),
              ),
            )
            .where(
              and(
                ne(this.sources.threadMessage.records.variant, "hidden"),
                ne(this.sources.chatThread.records.variant, "hidden"),
                eq(this.sources.threadMessage.records.threadId, scope.threadId),
                eq(
                  this.sources.threadMessage.records.messageId,
                  this.sources.message.records.id,
                ),
                eq(this.sources.chatThread.records.chatId, scope.chatId),
                visibility(
                  threadRoute,
                  this.sources.chatThread.records.threadId,
                ),
                visibility(chatThreadRoute, this.sources.chatThread.records.id),
                visibility(
                  threadMessageRoute,
                  this.sources.threadMessage.records.id,
                ),
              ),
            ),
        )
      : undefined;
    const rows = await this.subject.readQueries
      .select({ id: this.sources.message.records.id })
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
          ne(this.sources.message.records.variant, "hidden"),
          ne(this.sources.chatMessage.records.variant, "hidden"),
          eq(this.sources.chatMessage.records.chatId, scope.chatId),
          inArray(this.sources.message.records.id, ids),
          after &&
            and(
              eq(this.sources.chatMessage.records.variant, "default"),
              gt(this.sources.chatMessage.records.createdAt, after),
            ),
          visibility(messageRoute, this.sources.message.records.id),
          visibility(chatMessageRoute, this.sources.chatMessage.records.id),
          thread,
        ),
      );
    return new Set(rows.map(({ id }) => id));
  }
}
