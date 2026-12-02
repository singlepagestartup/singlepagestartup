import { and, asc, desc, eq, getTableColumns, inArray, sql } from "drizzle-orm";
import { Table as Transaction } from "@sps/billing/models/transaction/backend/repository/database";
import { Table as Wallets } from "@sps/billing/relations/transactions-to-wallets/backend/repository/database";
import { Table as Tasks } from "@sps/crm/relations/tasks-to-billing-module-transactions/backend/repository/database";
import "reflect-metadata";
import type { IWorkReceipt } from "@sps/rbac/relations/subjects-to-billing-module-transactions/sdk/model";
import { injectFromBase, injectable } from "inversify";
import {
  DatabaseRepository,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/relations/subjects-to-billing-module-transactions/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  private async receipts() {
    await this.trackRead();
    for (const table of [Transaction, Tasks, Wallets]) {
      await trackRepositoryRead(table, this.db);
    }
    return {
      query: this.db
        .select({
          ...getTableColumns(Transaction),
          subjectTransactionId: Table.id,
          storeId: Table.storeId,
          actorId: Table.actorId,
          senderId: Table.senderId,
          recipientId: Table.recipientId,
          operationKey: Table.operationKey,
          advanceRecipientId: Table.advanceRecipientId,
          workFunding: sql<
            IWorkReceipt["workFunding"]
          >`CASE WHEN ${Table.workFunding} IS NULL THEN NULL
        ELSE (${Table.workFunding}-'providerSubjectId') || jsonb_strip_nulls(jsonb_build_object(
          'payerWalletId',${Wallets.senderWalletId},'recipientWalletId',${Wallets.recipientWalletId},'precision',${Transaction.fundingPrecision},
          'provider',CASE WHEN ${Table.workFunding}->>'providerSubjectId' IS NOT NULL THEN
             jsonb_build_object('subjectId',${Table.workFunding}->>'providerSubjectId','walletId',${Transaction.providerWalletId}) END))
        END`,
          providerWork: Table.providerWork,
          settlement: sql<
            IWorkReceipt["settlement"]
          >`CASE WHEN ${Table.settlementProviderSubjectId} IS NULL THEN ${Transaction.settlement}
        ELSE ${Transaction.settlement} || jsonb_build_object('providerSubjectId',${Table.settlementProviderSubjectId}) END`,
          taskId: Tasks.taskId,
          stageId: Tasks.stageId,
          eventId: Tasks.eventId,
          budget: Tasks.budget,
          runBudget: Tasks.runBudget,
          senderWalletId: Wallets.senderWalletId,
          recipientWalletId: Wallets.recipientWalletId,
          advanceRecipientWalletId: Wallets.advanceRecipientWalletId,
        })
        .from(Table)
        .innerJoin(Transaction, eq(Table.transactionId, Transaction.id))
        .innerJoin(Tasks, eq(Tasks.transactionId, Transaction.id))
        .innerJoin(Wallets, eq(Wallets.transactionId, Transaction.id)),
    };
  }

  async byKey(storeId: string, key: string) {
    const { query } = await this.receipts();
    const [row] = await query
      .where(and(eq(Table.storeId, storeId), eq(Table.operationKey, key)))
      .limit(1);
    return row;
  }

  async byTransactionIds(storeId: string, transactionIds: string[]) {
    if (!transactionIds.length) {
      return [];
    }
    const { query } = await this.receipts();
    return query.where(
      and(
        eq(Table.storeId, storeId),
        inArray(Table.transactionId, transactionIds),
      ),
    );
  }

  async forTasks(
    storeId: string,
    taskIds: string[],
    filters: { senderId?: string; settledOnly?: boolean } = {},
  ) {
    if (!taskIds.length) {
      return [];
    }
    const { query } = await this.receipts();
    return query
      .where(
        and(
          eq(Table.storeId, storeId),
          inArray(Tasks.taskId, taskIds),
          inArray(Transaction.purpose, [
            "agent-work",
            "agent-work-payout",
            "customer-work-payment",
          ]),
          filters.senderId ? eq(Table.senderId, filters.senderId) : undefined,
          filters.settledOnly
            ? and(
                eq(Transaction.kind, "reserve"),
                eq(Transaction.state, "settled"),
              )
            : undefined,
        ),
      )
      .orderBy(asc(Transaction.id));
  }

  async history(storeId: string, before?: string, taskId?: string) {
    const { query } = await this.receipts();
    const earlier = before
      ? sql`(${Transaction.createdAt},${Transaction.id}) < (
      select t.created_at, t.id from ${Transaction} t join ${Table} s on s.transaction_id=t.id
      where s.store_id = ${storeId} and t.id = ${before})`
      : undefined;
    const rows = await query
      .where(
        and(
          eq(Table.storeId, storeId),
          taskId ? eq(Tasks.taskId, taskId) : undefined,
          earlier,
        ),
      )
      .orderBy(desc(Transaction.createdAt), desc(Transaction.id))
      .limit(101);
    return {
      items: rows.slice(0, 100),
      nextCursor: rows.length > 100 ? rows[99].id : null,
    };
  }

  async budgetCommitted(
    storeId: string,
    taskId: string,
    currencyId: string,
    eventId?: string,
    stageId?: string,
  ) {
    await this.trackRead();
    await trackRepositoryRead(Tasks, this.db);
    await trackRepositoryRead(Transaction, this.db);
    const used = sql`case when ${Transaction.state} = 'held' then ${Transaction.amount} when ${Transaction.state} = 'settled' then (${Transaction.settlement}->>'workAmount')::numeric else 0 end`;
    const [totals] = await this.db
      .select({
        committed: sql<string>`coalesce(sum(${used}),0)::text`,
        stageCommitted: sql<string>`coalesce(sum(${used}) filter (where ${Tasks.stageId} = ${stageId ?? null} or ${Tasks.stageId} is null),0)::text`,
        runCommitted: sql<string>`coalesce(sum(${used}) filter (where ${Tasks.eventId} = ${eventId ?? null}),0)::text`,
      })
      .from(Table)
      .innerJoin(Tasks, eq(Tasks.transactionId, Table.transactionId))
      .innerJoin(Transaction, eq(Transaction.id, Table.transactionId))
      .where(
        and(
          eq(Table.storeId, storeId),
          eq(Tasks.taskId, taskId),
          eq(Transaction.kind, "reserve"),
          eq(Transaction.currencyId, currencyId),
        ),
      );
    return totals;
  }

  async pendingReconciliations(limit: number, storeId?: string) {
    const { query } = await this.receipts();
    return query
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
      .orderBy(Table.updatedAt, Table.transactionId)
      .limit(limit);
  }
}
