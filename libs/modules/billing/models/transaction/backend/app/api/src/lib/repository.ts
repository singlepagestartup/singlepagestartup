import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  and,
  desc,
  eq,
  getTableColumns,
  or,
  inArray,
  isNull,
  sql,
} from "drizzle-orm";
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

  async lockOperation(actorId: string, operationType: string, key: string) {
    await this.db.execute(
      sql`SELECT pg_advisory_xact_lock(hashtextextended(${JSON.stringify(["billing.wallet-operation", actorId, operationType, key])},0))`,
    );
  }

  async walletOperationByKey(
    actorId: string,
    operationType: NonNullable<typeof Table.$inferSelect.operationType>,
    operationKey: string,
  ) {
    await this.trackRead({
      and: [{ column: "actorId", method: "eq", value: actorId }],
    });
    const [record] = await this.db
      .select()
      .from(Table)
      .where(
        and(
          eq(Table.actorId, actorId),
          eq(Table.operationType, operationType),
          eq(Table.operationKey, operationKey),
        ),
      )
      .limit(1);
    return record;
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
      sql`exists (select 1 from jsonb_array_elements(${Table.walletPosting}->'legs') leg where leg->>'fromWalletId' = any(string_to_array(${walletIds.join(",")},',')) or leg->>'toWalletId' = any(string_to_array(${walletIds.join(",")},',')))`,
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
            sql`${Table.workFunding}->'provider'->>'walletId' = ${walletId}`,
          ),
          sql`(coalesce((${Table.workFunding}->>'precision')::integer,12)>${digits}::integer OR exists(select from unnest(ARRAY[${Table.amount},${Table.advanceAmount},${Table.runBudget},${Table.budget}]) quantity where trunc(quantity,${digits}::integer)<>quantity))`,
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
            sql`${Table.workFunding}->'provider'->>'walletId' = ${walletId}`,
          ),
        ),
      );
  }

  async history(storeId: string, before?: string, taskId?: string) {
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "storeId", method: "eq", value: storeId }],
    });
    await trackRepositoryRead(Parties, this.db);
    const pageSize = 100;
    const earlier = before
      ? sql`(${Table.createdAt}, ${Table.id}) < (
      select ${Table.createdAt}, ${Table.id} from ${Table}
      where ${Table.storeId} = ${storeId} and ${Table.id} = ${before})`
      : undefined;
    const rows = await this.db
      .select({
        ...getTableColumns(Table),
        senderWalletId: Parties.senderWalletId,
        recipientWalletId: Parties.recipientWalletId,
        advanceRecipientWalletId: Parties.advanceRecipientWalletId,
      })
      .from(Table)
      .innerJoin(Parties, eq(Parties.transactionId, Table.id))
      .where(
        and(
          eq(Table.storeId, storeId),
          isNull(Table.operationType),
          taskId ? eq(Table.taskId, taskId) : undefined,
          earlier,
        ),
      )
      .orderBy(desc(Table.createdAt), desc(Table.id))
      .limit(pageSize + 1);
    const items = rows.slice(0, pageSize);
    return {
      items,
      nextCursor: rows.length > pageSize ? items[pageSize - 1].id : null,
    };
  }

  pendingReconciliations(limit: number, storeId?: string) {
    return this.db
      .select()
      .from(Table)
      .where(
        and(
          storeId ? eq(Table.storeId, storeId) : undefined,
          sql`(${Table.providerWork} ->> 'reconcileRequested' = 'true'
        OR ${Table.providerWork} ->> 'state' IN ('received','settled')
        OR (${Table.providerWork} ->> 'state' = 'unknown' AND (
          ${Table.providerWork} ->> 'resolution' IS NOT NULL
          OR (${Table.providerWork} ->> 'provider' = 'openrouter'
            AND ${Table.providerWork} ->> 'providerRequestId' IS NOT NULL
            AND (${Table.providerWork} ->> 'checkedAt' IS NULL OR ${Table.updatedAt} < now() - interval '10 minutes'))))
        OR (${Table.providerWork} ->> 'state' = 'dispatching' AND ${Table.updatedAt} < now() - interval '3 minutes'))`,
        ),
      )
      .orderBy(Table.updatedAt, Table.id)
      .limit(limit);
  }

  async obligations(
    walletId: string,
    currencyId: string,
    storeId?: string,
    taskId?: string,
    eventId?: string,
    stageId?: string,
  ) {
    await trackRepositoryRead(Table, this.db);
    await trackRepositoryRead(Parties, this.db, {
      and: [{ column: "currencyId", method: "eq", value: currencyId }],
    });
    const wallet = or(
      eq(Parties.senderWalletId, walletId),
      eq(Parties.advanceRecipientWalletId, walletId),
    );
    const task =
      storeId && taskId
        ? and(
            eq(Table.storeId, storeId),
            eq(Table.taskId, taskId),
            eq(Table.kind, "reserve"),
          )
        : sql`false`;
    const used = sql`case when ${Table.state} = 'held' then ${Table.amount} when ${Table.state} = 'settled' then (${Table.settlement}->>'workAmount')::numeric else 0 end`;
    const [totals] = await this.db
      .select({
        held: sql<string>`coalesce(sum(case when ${Table.state} <> 'held' then 0 when ${Parties.senderWalletId} = ${walletId} then ${Table.amount}-${Table.advanceAmount} when ${Parties.advanceRecipientWalletId} = ${walletId} then ${Table.advanceAmount} else 0 end),0)::text`,
        committed: sql<string>`coalesce(sum(${used}) filter (where ${task}),0)::text`,
        stageCommitted: sql<string>`coalesce(sum(${used}) filter (where ${task} and (${Table.stageId} = ${stageId ?? null} or ${Table.stageId} is null)),0)::text`,
        runCommitted: sql<string>`coalesce(sum(${used}) filter (where ${task} and ${Table.eventId} = ${eventId ?? null}),0)::text`,
      })
      .from(Table)
      .innerJoin(Parties, eq(Parties.transactionId, Table.id))
      .where(and(eq(Parties.currencyId, currencyId), or(wallet, task)));
    return totals;
  }
}
