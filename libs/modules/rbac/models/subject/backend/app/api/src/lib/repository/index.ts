import { Table as SubjectIdentity } from "@sps/rbac/relations/subjects-to-identities/backend/repository/database";
import { Table as SubjectWallet } from "@sps/rbac/relations/subjects-to-billing-module-wallets/backend/repository/database";
import "reflect-metadata";
import { Table as RecordPermission } from "@sps/rbac/models/permission/backend/repository/database";
import { Table as RecordRole } from "@sps/rbac/models/role/backend/repository/database";
import { Table as RecordRolePermission } from "@sps/rbac/relations/roles-to-permissions/backend/repository/database";
import { Table as RecordSubjectRole } from "@sps/rbac/relations/subjects-to-roles/backend/repository/database";
import { injectFromBase, injectable } from "inversify";
import {
  activeRecord,
  DatabaseRepository,
  consistencyContext,
  recordTableForRoute,
  trackRepositoryRead,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/models/subject/backend/repository/database";
import { Table as SubjectOrder } from "@sps/rbac/relations/subjects-to-ecommerce-module-orders/backend/repository/database";
import { Table as SubjectProfile } from "@sps/rbac/relations/subjects-to-social-module-profiles/backend/repository/database";
import { and, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import { WorkspaceQueries } from "./workspace";
import { PublicationQueries } from "./publications";
import { VisibilityQueries } from "./visibility";
import { CatalogQueries } from "./catalog";
import { OrderQueries } from "./orders";
import { ChatHistoryQueries } from "./chat-history";
import { ChatActivityQueries } from "./chat-activity";
export type { IProviderOperationsForTaskScope } from "./workspace";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async revokeTokens(id: string) {
    await this.db
      .update(Table)
      .set({
        tokensValidAfter: sql`greatest(${Table.tokensValidAfter},clock_timestamp() at time zone 'UTC')`,
      })
      .where(eq(Table.id, id));
  }

  latestProviderOperationsForTask(
    ...args: Parameters<WorkspaceQueries["latestProviderOperationsForTask"]>
  ) {
    return new WorkspaceQueries(this.db).latestProviderOperationsForTask(
      ...args,
    );
  }

  async lockAnonymousSubject(id: string, updatedAt: Date) {
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "id", method: "eq", value: id }],
    });
    const [row] = await this.db
      .select({ id: Table.id })
      .from(Table)
      .where(
        and(
          activeRecord(Table),
          eq(Table.id, id),
          eq(Table.variant, "default"),
          eq(
            sql`date_trunc('milliseconds', ${Table.updatedAt})`,
            new Date(updatedAt).toISOString(),
          ),
        ),
      )
      .for("update");
    return row;
  }

  async hasRetainedSubjectLinks(id: string) {
    // A soft-deleted owner or participant still needs its links for restoration.
    for (const link of [
      SubjectIdentity,
      SubjectOrder,
      SubjectProfile,
      RecordSubjectRole,
      SubjectWallet,
    ]) {
      await trackRepositoryRead(link, this.db, {
        and: [{ column: "subjectId", method: "eq", value: id }],
      });
      const [retained] = await this.db
        .select({ id: link.id })
        .from(link)
        .where(eq(link.subjectId, id))
        .limit(1);
      if (retained) return true;
    }
    return false;
  }

  publicationImageScope() {
    return new PublicationQueries(this.db).publicationImageScope();
  }

  hasIndependentFileGrant(
    ...args: Parameters<PublicationQueries["hasIndependentFileGrant"]>
  ) {
    return new PublicationQueries(this.db).hasIndependentFileGrant(...args);
  }

  publicationPlacements(
    ...args: Parameters<PublicationQueries["publicationPlacements"]>
  ) {
    return new PublicationQueries(this.db).publicationPlacements(...args);
  }

  async hasStoredRoleAssignment(roleId: string) {
    await trackRepositoryRead(RecordSubjectRole, this.db, {
      and: [{ column: "roleId", method: "eq", value: roleId }],
    });
    return Boolean(
      await this.db.$count(
        RecordSubjectRole,
        eq(RecordSubjectRole.roleId, roleId),
      ),
    );
  }

  async personalRoleId(subjectId: string, create = true) {
    return this.withScopedLocks("rbac.personal-role", [subjectId], async () => {
      await trackRepositoryRead(RecordRole, this.db);
      await trackRepositoryRead(RecordSubjectRole, this.db, {
        and: [{ column: "subjectId", method: "eq", value: subjectId }],
      });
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
            activeRecord(RecordSubjectRole),
            activeRecord(RecordRole),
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
        await trackRepositoryRead(RecordSubjectRole, this.db, {
          and: [{ column: "roleId", method: "eq", value: current[0].id }],
        });
        const [foreign] = await this.db
          .select({ id: RecordSubjectRole.id })
          .from(RecordSubjectRole)
          .where(
            and(
              activeRecord(RecordSubjectRole),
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

  async lockPermissionTarget(route: string, id: string) {
    const target = recordTableForRoute(route);
    if (!target) throw new Error("Validation error. Unknown record collection");
    await trackRepositoryRead(target, this.db, {
      and: [{ column: "id", method: "eq", value: id }],
    });
    const [row] = await this.db
      .select({
        id: target.id,
        ...(target.variant && { variant: target.variant }),
        ...(target.privateDigest && { privateDigest: target.privateDigest }),
      })
      .from(target)
      .where(and(eq(target.id, id), activeRecord(target)))
      .for("update");
    return row;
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
          where: isNull(RecordPermission.deletedAt),
        });
      // Repeating a grant preserves any existing role restrictions.
      if (!roles.length) return;
      await trackRepositoryRead(RecordRole, this.db, {
        and: [{ column: "id", method: "inArray", value: roles }],
      });
      const activeRoles = await this.db
        .select({ id: RecordRole.id })
        .from(RecordRole)
        .where(and(activeRecord(RecordRole), inArray(RecordRole.id, roles)))
        .orderBy(RecordRole.id)
        .for("share");
      if (activeRoles.length !== roles.length)
        throw new Error("Conflict error. Cannot grant a removed role");
      await trackRepositoryRead(RecordPermission, this.db, {
        and: [{ column: "path", method: "inArray", value: distinct }],
      });
      const rows = await this.db
        .select({ id: RecordPermission.id })
        .from(RecordPermission)
        .where(
          and(
            activeRecord(RecordPermission),
            eq(RecordPermission.type, "HTTP"),
            eq(RecordPermission.method, "GET"),
            inArray(RecordPermission.path, distinct),
          ),
        )
        .orderBy(RecordPermission.path)
        .for("share");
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
          where: isNull(RecordRolePermission.deletedAt),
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

  recordVisibility(...args: Parameters<VisibilityQueries["recordVisibility"]>) {
    return new VisibilityQueries(this.db).recordVisibility(...args);
  }

  readableRecordPaths(
    ...args: Parameters<VisibilityQueries["readableRecordPaths"]>
  ) {
    return new VisibilityQueries(this.db).readableRecordPaths(...args);
  }

  readableChatIds(...args: Parameters<VisibilityQueries["readableChatIds"]>) {
    return new VisibilityQueries(this.db).readableChatIds(...args);
  }

  readableChatMessageIds(
    ...args: Parameters<VisibilityQueries["readableChatMessageIds"]>
  ) {
    return new VisibilityQueries(this.db).readableChatMessageIds(...args);
  }

  workspaceStaffTaskIds(
    ...args: Parameters<WorkspaceQueries["workspaceStaffTaskIds"]>
  ) {
    return new WorkspaceQueries(this.db).workspaceStaffTaskIds(...args);
  }

  activeAtPublication(
    ...args: Parameters<WorkspaceQueries["activeAtPublication"]>
  ) {
    return new WorkspaceQueries(this.db).activeAtPublication(...args);
  }

  customerMessagesWhileWaiting(
    ...args: Parameters<WorkspaceQueries["customerMessagesWhileWaiting"]>
  ) {
    return new WorkspaceQueries(this.db).customerMessagesWhileWaiting(...args);
  }

  earlierWorkMessages(
    ...args: Parameters<WorkspaceQueries["earlierWorkMessages"]>
  ) {
    return new WorkspaceQueries(this.db).earlierWorkMessages(...args);
  }

  recentConsultationMessages(
    ...args: Parameters<WorkspaceQueries["recentConsultationMessages"]>
  ) {
    return new WorkspaceQueries(this.db).recentConsultationMessages(...args);
  }

  workConversationHistory(
    ...args: Parameters<WorkspaceQueries["workConversationHistory"]>
  ) {
    return new WorkspaceQueries(this.db).workConversationHistory(...args);
  }

  workspaceStaffAuthors(
    ...args: Parameters<WorkspaceQueries["workspaceStaffAuthors"]>
  ) {
    return new WorkspaceQueries(this.db).workspaceStaffAuthors(...args);
  }

  storeProductCounts(
    ...args: Parameters<CatalogQueries["storeProductCounts"]>
  ) {
    return new CatalogQueries(this.db).storeProductCounts(...args);
  }

  storeEmployeeCounts(
    ...args: Parameters<CatalogQueries["storeEmployeeCounts"]>
  ) {
    return new CatalogQueries(this.db).storeEmployeeCounts(...args);
  }

  storeEmployees(...args: Parameters<CatalogQueries["storeEmployees"]>) {
    return new CatalogQueries(this.db).storeEmployees(...args);
  }

  lockCatalogDirectoryVersion(
    ...args: Parameters<CatalogQueries["lockCatalogDirectoryVersion"]>
  ) {
    return new CatalogQueries(this.db).lockCatalogDirectoryVersion(...args);
  }

  storeCatalogDirectory(
    ...args: Parameters<CatalogQueries["storeCatalogDirectory"]>
  ) {
    return new CatalogQueries(this.db).storeCatalogDirectory(...args);
  }

  storeCatalogProducts(
    ...args: Parameters<CatalogQueries["storeCatalogProducts"]>
  ) {
    return new CatalogQueries(this.db).storeCatalogProducts(...args);
  }

  storeCustomers(...args: Parameters<OrderQueries["storeCustomers"]>) {
    return new OrderQueries(this.db).storeCustomers(...args);
  }

  storeOrderCount(...args: Parameters<OrderQueries["storeOrderCount"]>) {
    return new OrderQueries(this.db).storeOrderCount(...args);
  }

  storeOrder(...args: Parameters<OrderQueries["storeOrder"]>) {
    return new OrderQueries(this.db).storeOrder(...args);
  }

  storeOrders(...args: Parameters<OrderQueries["storeOrders"]>) {
    return new OrderQueries(this.db).storeOrders(...args);
  }

  storeCatalogProductOrders(
    ...args: Parameters<OrderQueries["storeCatalogProductOrders"]>
  ) {
    return new OrderQueries(this.db).storeCatalogProductOrders(...args);
  }

  threadPresenceMembers(
    ...args: Parameters<ChatHistoryQueries["threadPresenceMembers"]>
  ) {
    return new ChatHistoryQueries(this).threadPresenceMembers(...args);
  }

  chatHistory(...args: Parameters<ChatHistoryQueries["chatHistory"]>) {
    return new ChatHistoryQueries(this).chatHistory(...args);
  }

  chatPlacementTime(
    ...args: Parameters<ChatHistoryQueries["chatPlacementTime"]>
  ) {
    return new ChatHistoryQueries(this).chatPlacementTime(...args);
  }

  socialThreadActivity(
    ...args: Parameters<ChatActivityQueries["socialThreadActivity"]>
  ) {
    return new ChatActivityQueries(this).socialThreadActivity(...args);
  }

  canNotifyUnread(...args: Parameters<ChatActivityQueries["canNotifyUnread"]>) {
    return new ChatActivityQueries(this).canNotifyUnread(...args);
  }

  authoredThreadMessages(
    ...args: Parameters<ChatActivityQueries["authoredThreadMessages"]>
  ) {
    return new ChatActivityQueries(this).authoredThreadMessages(...args);
  }

  readableMessageProfile(
    ...args: Parameters<ChatActivityQueries["readableMessageProfile"]>
  ) {
    return new ChatActivityQueries(this).readableMessageProfile(...args);
  }

  async storefrontSelection(
    subjectId: string,
    storeId: string,
    channel: string,
  ) {
    await this.trackRead({
      and: [{ column: "id", method: "eq", value: subjectId }],
    });
    const [subject] = await this.db
      .select({ selections: Table.agentServicesSelections })
      .from(Table)
      .where(and(activeRecord(Table), eq(Table.id, subjectId)));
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
      .where(and(activeRecord(Table), eq(Table.id, subjectId)));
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

  telegramMessageBySource(
    ...args: Parameters<ChatHistoryQueries["telegramMessageBySource"]>
  ) {
    return new ChatHistoryQueries(this).telegramMessageBySource(...args);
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

  purchaseRetentionCandidates(
    ...args: Parameters<OrderQueries["purchaseRetentionCandidates"]>
  ) {
    return new OrderQueries(this.db).purchaseRetentionCandidates(...args);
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
      .where(and(activeRecord(Table), eq(Table.id, subjectId)))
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
