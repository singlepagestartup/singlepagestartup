import Decimal from "decimal.js";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { and, desc, eq, getTableColumns, or, inArray, sql } from "drizzle-orm";
import { Table as Settlements } from "@sps/billing/relations/transactions-to-transactions/backend/repository/database";
import { Table as WalletLinks } from "@sps/billing/relations/transactions-to-wallets/backend/repository/database";
import { walletParties as Parties } from "@sps/billing/relations/transactions-to-wallets/backend/app/api/src/lib/repository";
import {
  DatabaseRepository,
  withConsistencyTransaction,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import { Table } from "@sps/billing/models/transaction/backend/repository/database";

export function walletPostingReceipt(
  row: Pick<
    typeof Table.$inferSelect,
    | "walletPosting"
    | "operationType"
    | "operationKey"
    | "purpose"
    | "currencyId"
    | "amount"
  >,
  wallets?: { senderWalletId: string; recipientWalletId: string },
) {
  if (!row.walletPosting) return null;
  if (!wallets || !row.operationType || !row.operationKey)
    throw new Error(
      "Configuration error. Wallet receipt has no recorded payment parties",
    );
  return {
    ...row.walletPosting,
    senderWalletId: wallets.senderWalletId,
    recipientWalletId: wallets.recipientWalletId,
    purpose: row.purpose,
    currencyId: row.currencyId,
    operationType: row.operationType,
    operationKey: row.operationKey,
    amount: new Decimal(row.amount).toFixed(),
  };
}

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
    await trackRepositoryRead(WalletLinks, this.db);
    const [record] = await this.db
      .select(getTableColumns(Table))
      .from(Table)
      .innerJoin(
        WalletLinks,
        and(
          eq(WalletLinks.transactionId, Table.id),
          eq(WalletLinks.variant, "sender"),
          eq(WalletLinks.walletId, senderWalletId),
        ),
      )
      .where(
        and(
          eq(Table.operationType, operationType),
          eq(Table.operationKey, operationKey),
        ),
      )
      .limit(1);
    return record && (await this.withWalletReceipts([record]))[0];
  }

  async withWalletReceipts<Row extends typeof Table.$inferSelect>(rows: Row[]) {
    const ids = rows.filter((row) => row.walletPosting).map((row) => row.id);
    let parties = new Map<
      string,
      { senderWalletId: string; recipientWalletId: string }
    >();
    if (ids.length) {
      await trackRepositoryRead(WalletLinks, this.db, {
        and: [{ column: "transactionId", method: "inArray", value: ids }],
      });
      const links = await this.db
        .select()
        .from(Parties)
        .where(inArray(Parties.transactionId, ids));
      parties = new Map(links.map((link) => [link.transactionId, link]));
    }
    return rows.map((row) => ({
      ...row,
      walletPosting: walletPostingReceipt(row, parties.get(row.id)),
    }));
  }

  async walletOperationRows(
    walletIds: string[],
    limit: number,
    before?: string,
  ) {
    await this.trackRead();
    await trackRepositoryRead(WalletLinks, this.db);
    await trackRepositoryRead(Settlements, this.db);
    const matches = or(
      inArray(Parties.senderWalletId, walletIds),
      inArray(Parties.recipientWalletId, walletIds),
      inArray(Parties.advanceRecipientWalletId, walletIds),
      sql`exists (select 1 from jsonb_array_elements(${Table.walletPosting}->'movements') movement where movement->>'fromWalletId' = any(string_to_array(${walletIds.join(",")},',')) or movement->>'toWalletId' = any(string_to_array(${walletIds.join(",")},',')))`,
    );
    const earlier = before
      ? sql`(${Table.createdAt},${Table.id}) < (select created_at,id from sps_bg_transaction where id = ${before})`
      : undefined;
    return this.db
      .selectDistinct({
        ...getTableColumns(Table),
        reservationId: Settlements.reservationTransactionId,
        senderWalletId: Parties.senderWalletId,
        recipientWalletId: Parties.recipientWalletId,
      })
      .from(Table)
      .innerJoin(Parties, eq(Parties.transactionId, Table.id))
      .leftJoin(
        Settlements,
        and(
          eq(Settlements.settlementTransactionId, Table.id),
          eq(Settlements.variant, "settlement"),
        ),
      )
      .where(and(matches, earlier))
      .orderBy(desc(Table.createdAt), desc(Table.id))
      .limit(limit);
  }

  async heldCurrencyPrecisions(params: {
    walletId?: string;
    currencyId?: string;
  }) {
    await this.trackRead();
    await trackRepositoryRead(WalletLinks, this.db);
    const { walletId, currencyId } = params;
    return this.db
      .select({
        currencyId: Table.currencyId,
        precision: sql<number>`max(coalesce(${Table.fundingPrecision},12))::integer`,
        amountDigits: sql<number>`max(greatest(scale(trim_scale(${Table.amount})),scale(trim_scale(${Table.advanceAmount}))))::integer`,
      })
      .from(Table)
      .innerJoin(Parties, eq(Table.id, Parties.transactionId))
      .where(
        and(
          eq(Table.state, "held"),
          walletId
            ? or(
                eq(Parties.senderWalletId, walletId),
                eq(Parties.recipientWalletId, walletId),
                eq(Parties.advanceRecipientWalletId, walletId),
                eq(Parties.providerWalletId, walletId),
              )
            : undefined,
          currencyId ? eq(Table.currencyId, currencyId) : undefined,
        ),
      )
      .groupBy(Table.currencyId);
  }

  async heldAmounts(walletId: string, currencyId: string) {
    await this.trackRead();
    await trackRepositoryRead(WalletLinks, this.db);
    const [totals] = await this.db
      .select({
        reserved: sql<string>`coalesce(sum(${Table.amount}) filter(where ${Parties.senderWalletId}=${walletId}),0)::text`,
        advanced: sql<string>`coalesce(sum(${Table.advanceAmount}) filter(where ${Parties.senderWalletId}=${walletId}),0)::text`,
        received: sql<string>`coalesce(sum(${Table.advanceAmount}) filter(where ${Parties.senderWalletId}<>${walletId} and ${Parties.advanceRecipientWalletId}=${walletId}),0)::text`,
      })
      .from(Table)
      .innerJoin(Parties, eq(Parties.transactionId, Table.id))
      .where(
        and(
          eq(Table.state, "held"),
          eq(Table.currencyId, currencyId),
          or(
            eq(Parties.senderWalletId, walletId),
            eq(Parties.advanceRecipientWalletId, walletId),
          ),
        ),
      );
    return totals;
  }
}
