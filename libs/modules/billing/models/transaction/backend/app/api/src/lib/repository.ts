import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { and, desc, eq, getTableColumns, or, inArray, sql } from "drizzle-orm";
import { Table as Parties } from "@sps/billing/relations/transactions-to-wallets/backend/repository/database";
import {
  DatabaseRepository,
  withConsistencyTransaction,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import { Table } from "@sps/billing/models/transaction/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  atomic<T>(run: () => Promise<T>) {
    return withConsistencyTransaction(this.db, run);
  }

  async lockOperation(
    senderWalletId: string,
    operationType: string,
    key: string,
  ) {
    await this.db.execute(
      sql`SELECT pg_advisory_xact_lock(hashtextextended(${JSON.stringify(["billing.wallet-operation", senderWalletId, operationType, key])},0))`,
    );
  }

  async walletOperationByKey(
    senderWalletId: string,
    operationType: NonNullable<typeof Table.$inferSelect.operationType>,
    operationKey: string,
  ) {
    await this.trackRead();
    const [record] = await this.db
      .select()
      .from(Table)
      .where(
        and(
          sql`${Table.walletPosting}->>'senderWalletId' = ${senderWalletId}`,
          eq(Table.operationType, operationType),
          eq(Table.operationKey, operationKey),
        ),
      )
      .limit(1);
    return record;
  }

  async externalCreditByKey(operationKey: string) {
    await this.trackRead();
    const [receipt] = await this.db
      .select()
      .from(Table)
      .where(
        and(
          eq(Table.operationType, "deposit"),
          eq(Table.operationKey, operationKey),
        ),
      )
      .limit(1);
    return receipt;
  }

  async listWalletOperations(
    walletIds: string[],
    params: { before?: string; limit?: number } = {},
  ) {
    const limit = Math.max(1, Math.min(100, params.limit ?? 50));
    if (!walletIds.length) {
      return { items: [], nextCursor: null };
    }
    await this.trackRead();
    await trackRepositoryRead(Parties, this.db);
    const matches = or(
      inArray(Parties.senderWalletId, walletIds),
      inArray(Parties.recipientWalletId, walletIds),
      inArray(Parties.advanceRecipientWalletId, walletIds),
      sql`exists (select 1 from jsonb_array_elements(${Table.walletPosting}->'movements') movement where movement->>'fromWalletId' = any(string_to_array(${walletIds.join(",")},',')) or movement->>'toWalletId' = any(string_to_array(${walletIds.join(",")},',')))`,
    );
    const earlier = params.before
      ? sql`(${Table.createdAt},${Table.id}) < (select created_at,id from sps_bg_transaction where id = ${params.before})`
      : undefined;
    const rows = await this.db
      .select({
        ...getTableColumns(Table),
        senderWalletId: Parties.senderWalletId,
        recipientWalletId: Parties.recipientWalletId,
      })
      .from(Table)
      .innerJoin(Parties, eq(Parties.transactionId, Table.id))
      .where(and(matches, earlier))
      .orderBy(desc(Table.createdAt), desc(Table.id))
      .limit(limit + 1);
    const items = rows.slice(0, limit);
    return {
      items,
      nextCursor: rows.length > limit ? items[limit - 1].id : null,
    };
  }

  async checkHoldPrecision(
    walletId: string,
    currencyId: string,
    digits: number,
  ) {
    const [row] = await this.db
      .select({ id: Table.id })
      .from(Table)
      .innerJoin(Parties, eq(Table.id, Parties.transactionId))
      .where(
        and(
          eq(Table.state, "held"),
          eq(Table.currencyId, currencyId),
          or(
            eq(Parties.senderWalletId, walletId),
            eq(Parties.recipientWalletId, walletId),
            eq(Parties.advanceRecipientWalletId, walletId),
            eq(Table.providerWalletId, walletId),
          ),
          sql`(coalesce(${Table.fundingPrecision},12)>${digits}::integer OR exists(select from unnest(ARRAY[${Table.amount},${Table.advanceAmount}]) quantity where trunc(quantity,${digits}::integer)<>quantity))`,
        ),
      )
      .limit(1);
    if (row) {
      throw new Error(
        "Conflict error. Open wallet obligation exceeds currency precision",
      );
    }
  }

  async activeWalletCurrencies(walletId: string) {
    return this.db
      .selectDistinct({ currencyId: Parties.currencyId })
      .from(Table)
      .innerJoin(Parties, eq(Table.id, Parties.transactionId))
      .where(
        and(
          eq(Table.state, "held"),
          or(
            eq(Parties.senderWalletId, walletId),
            eq(Parties.recipientWalletId, walletId),
            eq(Parties.advanceRecipientWalletId, walletId),
            eq(Table.providerWalletId, walletId),
          ),
        ),
      );
  }

  async obligations(walletId: string, currencyId: string) {
    await this.trackRead();
    await trackRepositoryRead(Parties, this.db);
    const [totals] = await this.db
      .select({
        held: sql<string>`coalesce(sum(case when ${Parties.senderWalletId} = ${walletId} then ${Table.amount}-${Table.advanceAmount} else ${Table.advanceAmount} end),0)::text`,
      })
      .from(Table)
      .innerJoin(Parties, eq(Parties.transactionId, Table.id))
      .where(
        and(
          eq(Table.state, "held"),
          eq(Parties.currencyId, currencyId),
          or(
            eq(Parties.senderWalletId, walletId),
            eq(Parties.advanceRecipientWalletId, walletId),
          ),
        ),
      );
    return totals;
  }
}
