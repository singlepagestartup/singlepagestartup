import type { IReadProjection } from "@sps/shared-backend-api";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  activeRecord,
  DatabaseRepository,
  consistencyContext,
  trackRepositoryRead,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/models/subject/backend/repository/database";
import { and, eq, sql } from "drizzle-orm";
@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  chatActorProjection(alias: string) {
    return this.scopedProjection(alias, undefined, false, this.readScope, {
      id: Table.id,
      variant: Table.variant,
      socialThreadReadsSince: Table.socialThreadReadsSince,
    }) as unknown as IReadProjection<
      Pick<
        typeof Table.$inferSelect,
        "id" | "variant" | "socialThreadReadsSince"
      >
    >;
  }

  async revokeTokens(id: string) {
    await this.db
      .update(Table)
      .set({
        tokensValidAfter: sql`greatest(${Table.tokensValidAfter},clock_timestamp() at time zone 'UTC')`,
      })
      .where(eq(Table.id, id));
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

  withGrantTransaction<T>(operation: () => Promise<T>): Promise<T> {
    // Roll back the new read even if an enclosing transaction handles a failed binding.
    return withConsistencyTransaction(this.db, operation);
  }

  withPersonalRoleLock<T>(id: string, operation: () => Promise<T>) {
    return this.withScopedLocks("rbac.personal-role", [id], operation);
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
    // A failed owner assignment must also roll back when a caller handles the error.
    return this.withScopedLocks("rbac.catalog", keys, operation, true);
  }

  withChatSettingsLock<T>(chatId: string, operation: () => Promise<T>) {
    return this.withScopedLocks("rbac.chat-settings", [chatId], operation);
  }

  withTelegramTopicLock<T>(scope: string, operation: () => Promise<T>) {
    return this.withScopedLocks("rbac.telegram-topic", [scope], operation);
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

  withTransactionEntryLocks<T>(keys: string[], operation: () => Promise<T>) {
    return this.withScopedLocks(
      "rbac.transaction-entry",
      keys,
      operation,
      true,
    );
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
