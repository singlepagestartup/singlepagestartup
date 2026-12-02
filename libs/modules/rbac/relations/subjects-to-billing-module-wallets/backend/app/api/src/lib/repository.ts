import { Table as WorkWallets } from "@sps/billing/relations/transactions-to-wallets/backend/repository/database";
import {
  withConsistencyTransaction,
  consistencyContext,
} from "@sps/shared-backend-api";
import { or } from "drizzle-orm";
import "reflect-metadata";
import { and, asc, eq, sql } from "drizzle-orm";
import { injectFromBase, injectable } from "inversify";
import { DatabaseRepository } from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/relations/subjects-to-billing-module-wallets/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async accessible(subjectId: string) {
    await this.trackRead({
      and: [{ column: "subjectId", method: "eq", value: subjectId }],
    });
    return this.db
      .select()
      .from(Table)
      .where(eq(Table.subjectId, subjectId))
      .orderBy(asc(Table.createdAt), asc(Table.id));
  }

  async forWallet(walletId: string) {
    await this.trackRead({
      and: [{ column: "billingModuleWalletId", method: "eq", value: walletId }],
    });
    const [row] = await this.db
      .select()
      .from(Table)
      .where(eq(Table.billingModuleWalletId, walletId))
      .limit(1);
    return row;
  }

  async withOwnershipLock<T>(
    id: string,
    operation: (owner: typeof Table.$inferSelect | undefined) => Promise<T>,
  ): Promise<T> {
    const execute = async () => {
      const [row] = await this.db
        .select()
        .from(Table)
        .where(eq(Table.id, id))
        .for("update");
      return operation(row);
    };
    return consistencyContext.getStore()?.database
      ? execute()
      : withConsistencyTransaction(this.db, execute);
  }
  async walletHasPostings(walletId: string) {
    const [row] = await this.db
      .select({ id: WorkWallets.id })
      .from(WorkWallets)
      .where(
        or(
          eq(WorkWallets.senderWalletId, walletId),
          eq(WorkWallets.recipientWalletId, walletId),
          eq(WorkWallets.advanceRecipientWalletId, walletId),
          eq(WorkWallets.providerWalletId, walletId),
        ),
      )
      .limit(1);
    return Boolean(row);
  }
  async defaultWallet(subjectId: string) {
    await this.trackRead({
      and: [{ column: "subjectId", method: "eq", value: subjectId }],
    });
    const [owner] = await this.db
      .select()
      .from(Table)
      .where(and(eq(Table.subjectId, subjectId), eq(Table.variant, "default")));
    return owner?.billingModuleWalletId;
  }

  async ensureDefaultWallet(subjectId: string) {
    const [row] = await this.db.execute<{ walletId: string }>(
      sql`select sps_rc_default_billing_wallet(${subjectId}::uuid) AS "walletId"`,
    );
    return row.walletId;
  }
}
