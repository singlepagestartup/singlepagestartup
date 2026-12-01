import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import {
  DatabaseRepository,
  consistencyContext,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import {
  Table,
  type TWalletRole,
} from "@sps/ecommerce/relations/stores-to-billing-module-wallets/backend/repository/database";

export interface IAssignmentFilter {
  walletIds?: string[];
  walletId?: string;
  storeId?: string;
  role?: TWalletRole;
  currencyId?: string;
}
export interface IAssignment extends IAssignmentFilter {
  walletId: string;
  storeId: string;
  ownerId: string;
  role: TWalletRole;
}

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async current(filter: IAssignmentFilter) {
    await this.trackRead();
    return this.db
      .select()
      .from(Table)
      .where(
        and(
          isNull(Table.endsAt),
          filter.walletId ? eq(Table.walletId, filter.walletId) : undefined,
          filter.walletIds
            ? inArray(Table.walletId, filter.walletIds)
            : undefined,
          filter.storeId ? eq(Table.storeId, filter.storeId) : undefined,
          filter.role ? eq(Table.role, filter.role) : undefined,
          filter.currencyId
            ? eq(Table.currencyId, filter.currencyId)
            : undefined,
        ),
      );
  }
  async withLocks<T>(keys: string[], run: () => Promise<T>): Promise<T> {
    const locked = async () => {
      for (const key of [...new Set(keys)].sort()) {
        await this.db.execute(
          sql`select pg_advisory_xact_lock(hashtextextended(${"ecommerce-bank:" + key}, 0))`,
        );
      }
      return run();
    };
    if (consistencyContext.getStore()?.database) {
      return locked();
    }
    return withConsistencyTransaction(this.db, locked);
  }
  key(input: IAssignment) {
    if (input.role === "servicing") {
      return "servicing:" + input.walletId;
    }
    return [input.storeId, input.role, input.currencyId].join(":");
  }
  async close(id: string, now: Date) {
    const [closed] = await this.db
      .update(Table)
      .set({ endsAt: now, updatedAt: now })
      .where(and(eq(Table.id, id), isNull(Table.endsAt)))
      .returning();
    return closed;
  }
  async open(input: IAssignment, now: Date) {
    const [opened] = await this.db
      .insert(Table)
      .values({ ...input, startsAt: now })
      .returning();
    return opened;
  }
}
