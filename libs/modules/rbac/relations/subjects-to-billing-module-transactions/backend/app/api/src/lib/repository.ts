import { alias } from "drizzle-orm/pg-core";
import {
  and,
  asc,
  desc,
  eq,
  getTableColumns,
  inArray,
  sql,
  type SQL,
} from "drizzle-orm";
import { Table as Transaction } from "@sps/billing/models/transaction/backend/repository/database";
import { Table as Wallets } from "@sps/billing/relations/transactions-to-wallets/backend/repository/database";
import { Table as Tasks } from "@sps/crm/relations/tasks-to-billing-module-transactions/backend/repository/database";
import "reflect-metadata";
import { Table as Reservations } from "@sps/billing/relations/transactions-to-transactions/backend/repository/database";
import { Table as Events } from "@sps/crm/relations/tasks-to-stages-to-billing-module-transactions/backend/repository/database";
import { Table as FunnelTasks } from "@sps/crm/relations/funnels-to-tasks/backend/repository/database";
import { Table as Funnels } from "@sps/crm/models/funnel/backend/repository/database";
import { injectFromBase, injectable } from "inversify";
import {
  DatabaseRepository,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/relations/subjects-to-billing-module-transactions/backend/repository/database";

import { Table as Owners } from "@sps/rbac/relations/subjects-to-billing-module-wallets/backend/repository/database";
const Sender = alias(Owners, "work_sender");
const Recipient = alias(Owners, "work_recipient");
const AdvanceRecipient = alias(Owners, "work_advance_recipient");

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async adminAssociations(transactionIds: string[]) {
    if (!transactionIds.length) {
      return [];
    }

    for (const table of [
      Transaction,
      Wallets,
      Owners,
      Tasks,
      FunnelTasks,
      Funnels,
    ]) {
      await trackRepositoryRead(table, this.db);
    }

    return this.db
      .selectDistinct({
        transactionId: Transaction.id,
        storeId: Funnels.storeId,
        senderId: Sender.subjectId,
        recipientId: Recipient.subjectId,
        advanceRecipientId: AdvanceRecipient.subjectId,
      })
      .from(Transaction)
      .leftJoin(Wallets, eq(Wallets.transactionId, Transaction.id))
      .leftJoin(
        Sender,
        eq(Sender.billingModuleWalletId, Wallets.senderWalletId),
      )
      .leftJoin(
        Recipient,
        eq(Recipient.billingModuleWalletId, Wallets.recipientWalletId),
      )
      .leftJoin(
        AdvanceRecipient,
        eq(
          AdvanceRecipient.billingModuleWalletId,
          Wallets.advanceRecipientWalletId,
        ),
      )
      .leftJoin(
        Tasks,
        and(eq(Tasks.transactionId, Transaction.id), eq(Tasks.variant, "work")),
      )
      .leftJoin(
        FunnelTasks,
        and(
          eq(FunnelTasks.taskId, Tasks.taskId),
          eq(FunnelTasks.variant, "primary"),
        ),
      )
      .leftJoin(Funnels, eq(Funnels.id, FunnelTasks.funnelId))
      .where(inArray(Transaction.id, transactionIds));
  }

  private async receipts() {
    await this.trackRead();
    for (const table of [
      Transaction,
      Tasks,
      Wallets,
      Reservations,
      Events,
      FunnelTasks,
      Funnels,
      Owners,
    ]) {
      await trackRepositoryRead(table, this.db);
    }
    return {
      query: this.db
        .selectDistinct({
          ...getTableColumns(Transaction),
          subjectTransactionId: Table.id,
          subjectTransactionUpdatedAt: Table.updatedAt,
          storeId: Funnels.storeId,
          actorId: Table.actorId,
          senderId: Sender.subjectId,
          recipientId: Recipient.subjectId,
          operationKey: Table.operationKey,
          advanceRecipientId: AdvanceRecipient.subjectId,
          workFunding: Table.workFunding,
          providerWork: Table.providerWork,
          settlementProviderSubjectId: Table.settlementProviderSubjectId,
          reservationId: Reservations.reservationTransactionId,
          providerWalletId: Wallets.providerWalletId,
          taskId: Tasks.taskId,
          stageId: Tasks.stageId,
          eventId: Events.taskToStageId,
          budget: Tasks.budget,
          runBudget: Tasks.runBudget,
          senderWalletId: Wallets.senderWalletId,
          recipientWalletId: Wallets.recipientWalletId,
          advanceRecipientWalletId: Wallets.advanceRecipientWalletId,
        })
        .from(Table)
        .innerJoin(
          Transaction,
          and(
            eq(Table.transactionId, Transaction.id),
            eq(Table.variant, "work"),
          ),
        )
        .innerJoin(
          Tasks,
          and(
            eq(Tasks.transactionId, Transaction.id),
            eq(Tasks.variant, "work"),
          ),
        )
        .innerJoin(Wallets, eq(Wallets.transactionId, Transaction.id))
        .innerJoin(
          Sender,
          eq(Sender.billingModuleWalletId, Wallets.senderWalletId),
        )
        .innerJoin(
          Recipient,
          eq(Recipient.billingModuleWalletId, Wallets.recipientWalletId),
        )
        .leftJoin(
          AdvanceRecipient,
          eq(
            AdvanceRecipient.billingModuleWalletId,
            Wallets.advanceRecipientWalletId,
          ),
        )
        .innerJoin(
          FunnelTasks,
          and(
            eq(FunnelTasks.taskId, Tasks.taskId),
            eq(FunnelTasks.variant, "primary"),
          ),
        )
        .innerJoin(Funnels, eq(Funnels.id, FunnelTasks.funnelId))
        .leftJoin(
          Reservations,
          and(
            eq(Reservations.settlementTransactionId, Transaction.id),
            eq(Reservations.variant, "settlement"),
          ),
        )
        .leftJoin(
          Events,
          and(
            eq(Events.transactionId, Transaction.id),
            eq(Events.variant, "work"),
          ),
        ),
    };
  }

  async principals(transactionId: string) {
    await trackRepositoryRead(Wallets, this.db);
    await trackRepositoryRead(Owners, this.db);
    const [row] = await this.db
      .select({
        senderId: Sender.subjectId,
        recipientId: Recipient.subjectId,
        storeId: Funnels.storeId,
      })
      .from(Wallets)
      .innerJoin(
        Sender,
        eq(Sender.billingModuleWalletId, Wallets.senderWalletId),
      )
      .innerJoin(
        Recipient,
        eq(Recipient.billingModuleWalletId, Wallets.recipientWalletId),
      )
      .innerJoin(
        Tasks,
        and(
          eq(Tasks.transactionId, Wallets.transactionId),
          eq(Tasks.variant, "work"),
        ),
      )
      .innerJoin(
        FunnelTasks,
        and(
          eq(FunnelTasks.taskId, Tasks.taskId),
          eq(FunnelTasks.variant, "primary"),
        ),
      )
      .innerJoin(Funnels, eq(Funnels.id, FunnelTasks.funnelId))
      .where(eq(Wallets.transactionId, transactionId))
      .for("key share");
    return row;
  }

  async byKey(storeId: string, key: string) {
    const { query } = await this.receipts();
    const [row] = await query
      .where(and(eq(Funnels.storeId, storeId), eq(Table.operationKey, key)))
      .limit(1);
    return row;
  }

  async byTransactionIds(
    storeId: string | undefined,
    transactionIds: string[],
  ) {
    if (!transactionIds.length) {
      return [];
    }
    const { query } = await this.receipts();
    return query.where(
      and(
        storeId ? eq(Funnels.storeId, storeId) : undefined,
        inArray(Table.transactionId, transactionIds),
      ),
    );
  }

  async forTasks(
    storeId: string,
    taskIds: string[],
    filters: {
      senderId?: string;
      kind?: "reserve";
      state?: "settled";
      purposes: string[];
    },
  ) {
    if (!taskIds.length) {
      return [];
    }
    const { query } = await this.receipts();
    return query
      .where(
        and(
          eq(Funnels.storeId, storeId),
          inArray(Tasks.taskId, taskIds),
          inArray(Transaction.purpose, filters.purposes),
          filters.senderId ? eq(Sender.subjectId, filters.senderId) : undefined,
          filters.kind ? eq(Transaction.kind, filters.kind) : undefined,
          filters.state ? eq(Transaction.state, filters.state) : undefined,
        ),
      )
      .orderBy(asc(Transaction.id));
  }

  async history(
    storeId: string,
    before: string | undefined,
    taskId: string | undefined,
    limit: number,
  ) {
    const { query } = await this.receipts();
    const earlier = before
      ? sql`(${Transaction.createdAt},${Transaction.id}) < (
      select t.created_at,t.id from ${Transaction} t join ${Tasks} l on l.transaction_id=t.id and l.variant='work'
      join ${FunnelTasks} ft on ft.task_id=l.task_id and ft.variant='primary'
      join ${Funnels} f on f.id=ft.funnel_id where f.store_id=${storeId} and t.id=${before})`
      : undefined;
    return query
      .where(
        and(
          eq(Funnels.storeId, storeId),
          taskId ? eq(Tasks.taskId, taskId) : undefined,
          earlier,
        ),
      )
      .orderBy(desc(Transaction.createdAt), desc(Transaction.id))
      .limit(limit);
  }

  async reservations(storeId: string, taskId: string, currencyId: string) {
    const { query } = await this.receipts();
    return query.where(
      and(
        eq(Funnels.storeId, storeId),
        eq(Tasks.taskId, taskId),
        eq(Transaction.kind, "reserve"),
        eq(Transaction.currencyId, currencyId),
      ),
    );
  }

  async requestWork(storeId: string, taskId: string, holdId: string) {
    const { query } = await this.receipts();
    return query.where(
      and(
        eq(Funnels.storeId, storeId),
        eq(Tasks.taskId, taskId),
        eq(Transaction.kind, "reserve"),
        eq(sql`${Table.workFunding}->>'requestHoldId'`, holdId),
      ),
    );
  }

  async pendingReconciliations(
    limit: number,
    storeId: string | undefined,
    eligible: SQL,
  ) {
    const { query } = await this.receipts();
    return query
      .where(and(storeId ? eq(Funnels.storeId, storeId) : undefined, eligible))
      .orderBy(Table.updatedAt, Transaction.id)
      .limit(limit);
  }
}
