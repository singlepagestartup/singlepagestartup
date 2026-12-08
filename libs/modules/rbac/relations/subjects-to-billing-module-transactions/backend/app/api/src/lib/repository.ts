import { alias } from "drizzle-orm/pg-core";
import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNull,
  sql,
  type SQL,
  type SQLWrapper,
} from "drizzle-orm";
import { Table as Transaction } from "@sps/billing/models/transaction/backend/repository/database";
import { Table as WalletLinks } from "@sps/billing/relations/transactions-to-wallets/backend/repository/database";
import { walletParties as Wallets } from "@sps/billing/relations/transactions-to-wallets/backend/app/api/src/lib/repository";
import { Table as Execution } from "@sps/rbac/models/execution/backend/repository/database";
import { Table as ExecutionLinks } from "@sps/rbac/relations/executions-to-billing-module-transactions/backend/repository/database";
import { Table as ExecutionStages } from "@sps/rbac/relations/executions-to-crm-module-tasks-to-stages/backend/repository/database";
import { Table as IndependentConnections } from "@sps/rbac/relations/subjects-to-identities-to-billing-module-transactions/backend/repository/database";
import { Table as ProviderConnections } from "@sps/rbac/relations/subjects-to-identities/backend/repository/database";
import { Table as Stage } from "@sps/crm/models/stage/backend/repository/database";
import { Table as TaskStage } from "@sps/crm/relations/tasks-to-stages/backend/repository/database";
import { Table as FundingOrders } from "@sps/ecommerce/relations/orders-to-billing-module-transactions/backend/repository/database";
import { Table as FundingAssignments } from "@sps/ecommerce/relations/stores-to-billing-module-wallets-to-billing-module-transactions/backend/repository/database";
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
const BudgetStage = alias(Events, "work_budget_stage");
const BudgetTaskStage = alias(TaskStage, "work_budget_task_stage");
const OriginTransaction = alias(Transaction, "work_origin_transaction");
const ExecutionEvent = alias(ExecutionStages, "work_execution_event");
const IndependentOrigin = alias(TaskStage, "work_independent_origin");
const Reconciler = alias(Table, "work_resolving_subject");
const FundingProvider = alias(Owners, "work_funding_provider");
const SettlementProvider = alias(Table, "work_settlement_provider");
const RequestHolds = alias(Reservations, "work_request_hold");
const AdvanceRecipient = alias(Owners, "work_advance_recipient");

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  private async taskContext(transactionId: SQLWrapper) {
    for (const table of [
      Transaction,
      Reservations,
      Events,
      TaskStage,
      Stage,
      ExecutionLinks,
      ExecutionStages,
      Execution,
    ]) {
      await trackRepositoryRead(table, this.db);
    }
    const rootId = sql<string>`coalesce(${Reservations.targetTransactionId}, ${OriginTransaction.id})`;
    const isRoot = sql`${Reservations.targetTransactionId} is null`;
    const taskId = sql<string>`coalesce(${TaskStage.taskId}, ${IndependentOrigin.taskId})`;
    const executionUsesStageBudget = sql`${Execution.budget} ->> 'scope' = 'stage'`;
    const budgetStageId = sql<string | null>`
      case when ${Execution.id} is null then ${BudgetTaskStage.stageId}
        when ${executionUsesStageBudget} then ${TaskStage.stageId}
      end
    `;
    return this.db
      .selectDistinct({
        taskId: taskId.as("work_origin_task_id"),
        reservationId: Reservations.targetTransactionId,
        providerConnectionId: sql<string | null>`
          case when ${isRoot} then ${Execution.providerConnectionId} end
        `.as("work_receipt_provider_connection_id"),
        executionId: sql<string | null>`
          case when ${isRoot} then ${Execution.id} end
        `.as("work_receipt_execution_id"),
        stageId: Stage.key,
        eventId: sql<string | null>`
          coalesce(${ExecutionEvent.crmModuleTaskStageId},
            case when ${Events.variant} = 'work' then ${Events.taskToStageId} end)
        `.as("work_origin_event_id"),
        budget: sql<string | null>`
          case when ${Execution.id} is null then ${Events.budget}
            when ${executionUsesStageBudget} then (${Execution.budget} ->> 'stageAmount')::numeric(44,18)
            else (${Execution.budget} ->> 'taskAmount')::numeric(44,18)
          end
        `.as("work_origin_budget"),
        runBudget: sql<string | null>`
          coalesce((${Execution.budget} ->> 'runAmount')::numeric(44,18), ${Events.runBudget})
        `.as("work_origin_run_budget"),
      })
      .from(OriginTransaction)
      .leftJoin(
        Reservations,
        and(
          eq(Reservations.sourceTransactionId, OriginTransaction.id),
          eq(Reservations.variant, "settlement"),
        ),
      )
      .leftJoin(
        ExecutionLinks,
        and(
          eq(ExecutionLinks.billingModuleTransactionId, rootId),
          eq(ExecutionLinks.variant, "reservation"),
        ),
      )
      .leftJoin(Execution, eq(Execution.id, ExecutionLinks.executionId))
      .leftJoin(
        ExecutionStages,
        and(
          eq(ExecutionStages.executionId, Execution.id),
          eq(ExecutionStages.variant, "origin-stage"),
        ),
      )
      .leftJoin(
        TaskStage,
        eq(TaskStage.id, ExecutionStages.crmModuleTaskStageId),
      )
      .leftJoin(
        ExecutionEvent,
        and(
          eq(ExecutionEvent.executionId, Execution.id),
          eq(ExecutionEvent.variant, "event"),
        ),
      )
      .leftJoin(
        Events,
        and(
          eq(Events.transactionId, rootId),
          inArray(Events.variant, ["work", "task-scope"]),
          isNull(Execution.id),
        ),
      )
      .leftJoin(
        IndependentOrigin,
        eq(IndependentOrigin.id, Events.taskToStageId),
      )
      .leftJoin(
        BudgetStage,
        and(
          eq(BudgetStage.transactionId, rootId),
          eq(BudgetStage.variant, "budget-stage"),
          isNull(Execution.id),
        ),
      )
      .leftJoin(
        BudgetTaskStage,
        eq(BudgetTaskStage.id, BudgetStage.taskToStageId),
      )
      .leftJoin(Stage, eq(Stage.id, budgetStageId))
      .where(
        and(
          eq(OriginTransaction.id, transactionId),
          sql`${taskId} is not null`,
        ),
      )
      .as("work_task_context");
  }

  async adminAssociations(transactionIds: string[]) {
    if (!transactionIds.length) {
      return [];
    }

    for (const table of [
      Transaction,
      WalletLinks,
      Owners,
      FunnelTasks,
      Funnels,
    ]) {
      await trackRepositoryRead(table, this.db);
    }
    const context = await this.taskContext(Transaction.id);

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
      .leftJoinLateral(context, sql`true`)
      .leftJoin(
        FunnelTasks,
        and(
          eq(FunnelTasks.taskId, context.taskId),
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
      WalletLinks,
      Reservations,
      FundingOrders,
      FundingAssignments,
      IndependentConnections,
      ProviderConnections,
      FunnelTasks,
      Funnels,
      Owners,
    ]) {
      await trackRepositoryRead(table, this.db);
    }
    const context = await this.taskContext(Transaction.id);
    return {
      context,
      query: this.db
        .selectDistinct({
          transactionId: Transaction.id,
          transactionCreatedAt: Transaction.createdAt,
          subjectTransactionId: Table.id,
          subjectTransactionUpdatedAt: Table.updatedAt,
          storeId: Funnels.storeId,
          actorId: Table.subjectId,
          senderId: Sender.subjectId,
          recipientId: Recipient.subjectId,
          operationKey: Table.operationKey,
          advanceRecipientId: AdvanceRecipient.subjectId,
          workFunding: Table.workFunding,
          providerWork: Table.providerWork,
          connectionId: ProviderConnections.id,
          providerExecutorId: ProviderConnections.subjectId,
          resolutionActorId: Reconciler.subjectId,
          settlementProviderSubjectId: SettlementProvider.subjectId,
          providerSubjectId: FundingProvider.subjectId,
          requestHoldId: RequestHolds.targetTransactionId,
          orderId: FundingOrders.orderId,
          assignmentId: FundingAssignments.storesToBillingModuleWalletsId,
          reservationId: context.reservationId,
          providerWalletId: Wallets.providerWalletId,
          taskId: context.taskId,
          stageId: sql<
            string | null
          >`case when ${context.reservationId} is null then ${context.stageId} end`,
          eventId: sql<
            string | null
          >`case when ${context.reservationId} is null then ${context.eventId} end`,
          budget: sql<
            string | null
          >`case when ${context.reservationId} is null then ${context.budget} end`,
          runBudget: sql<
            string | null
          >`case when ${context.reservationId} is null then ${context.runBudget} end`,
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
        .innerJoinLateral(context, sql`true`)
        .innerJoin(Wallets, eq(Wallets.transactionId, Transaction.id))
        .leftJoin(
          FundingOrders,
          and(
            eq(FundingOrders.transactionId, Transaction.id),
            eq(FundingOrders.variant, "work-funding"),
          ),
        )
        .leftJoin(
          FundingAssignments,
          and(
            eq(FundingAssignments.billingModuleTransactionId, Transaction.id),
            eq(FundingAssignments.variant, "work-funding"),
          ),
        )
        .leftJoin(
          IndependentConnections,
          and(
            isNull(context.executionId),
            eq(
              IndependentConnections.billingModuleTransactionId,
              Transaction.id,
            ),
            eq(IndependentConnections.variant, "provider-connection"),
          ),
        )
        .leftJoin(
          ProviderConnections,
          and(
            eq(
              ProviderConnections.id,
              sql`coalesce(${context.providerConnectionId}, ${IndependentConnections.subjectsToIdentitiesId})`,
            ),
            eq(ProviderConnections.variant, "provider-connection"),
          ),
        )
        .leftJoin(
          Reconciler,
          and(
            eq(Reconciler.transactionId, Transaction.id),
            eq(Reconciler.variant, "reconciler"),
          ),
        )
        .leftJoin(
          FundingProvider,
          eq(FundingProvider.billingModuleWalletId, Wallets.providerWalletId),
        )
        .leftJoin(
          SettlementProvider,
          and(
            eq(SettlementProvider.transactionId, Transaction.id),
            eq(SettlementProvider.variant, "settlement-provider"),
          ),
        )
        .leftJoin(
          RequestHolds,
          and(
            eq(RequestHolds.sourceTransactionId, Transaction.id),
            eq(RequestHolds.variant, "request-hold"),
          ),
        )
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
            eq(FunnelTasks.taskId, context.taskId),
            eq(FunnelTasks.variant, "primary"),
          ),
        )
        .innerJoin(Funnels, eq(Funnels.id, FunnelTasks.funnelId)),
    };
  }

  async principals(transactionId: string) {
    for (const table of [WalletLinks, Owners, FunnelTasks, Funnels]) {
      await trackRepositoryRead(table, this.db);
    }
    const context = await this.taskContext(Wallets.transactionId);
    const [row] = await this.db
      .select({
        senderId: Sender.subjectId,
        recipientId: Recipient.subjectId,
        storeId: Funnels.storeId,
        providerSubjectId: FundingProvider.subjectId,
      })
      .from(Wallets)
      .leftJoin(
        FundingProvider,
        eq(FundingProvider.billingModuleWalletId, Wallets.providerWalletId),
      )
      .innerJoin(
        Sender,
        eq(Sender.billingModuleWalletId, Wallets.senderWalletId),
      )
      .innerJoin(
        Recipient,
        eq(Recipient.billingModuleWalletId, Wallets.recipientWalletId),
      )
      .innerJoinLateral(context, sql`true`)
      .innerJoin(
        FunnelTasks,
        and(
          eq(FunnelTasks.taskId, context.taskId),
          eq(FunnelTasks.variant, "primary"),
        ),
      )
      .innerJoin(Funnels, eq(Funnels.id, FunnelTasks.funnelId))
      .where(eq(Wallets.transactionId, transactionId))
      .for("key share", { of: [Sender, Recipient] });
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
    const { query, context } = await this.receipts();
    return query
      .where(
        and(
          eq(Funnels.storeId, storeId),
          inArray(context.taskId, taskIds),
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
    let earlier: SQL | undefined;
    if (before) {
      const anchor = alias(Transaction, "work_history_cursor");
      const anchorContext = await this.taskContext(anchor.id);
      const timestamp = this.db
        .selectDistinct({ createdAt: anchor.createdAt, id: anchor.id })
        .from(anchor)
        .innerJoinLateral(anchorContext, sql`true`)
        .innerJoin(
          FunnelTasks,
          and(
            eq(FunnelTasks.taskId, anchorContext.taskId),
            eq(FunnelTasks.variant, "primary"),
          ),
        )
        .innerJoin(Funnels, eq(Funnels.id, FunnelTasks.funnelId))
        .where(and(eq(Funnels.storeId, storeId), eq(anchor.id, before)));
      earlier = sql`(${Transaction.createdAt}, ${Transaction.id}) < (${timestamp})`;
    }
    const { query, context } = await this.receipts();
    return query
      .where(
        and(
          eq(Funnels.storeId, storeId),
          taskId ? eq(context.taskId, taskId) : undefined,
          earlier,
        ),
      )
      .orderBy(desc(Transaction.createdAt), desc(Transaction.id))
      .limit(limit);
  }

  async reservations(storeId: string, taskId: string) {
    const { query, context } = await this.receipts();
    return query.where(
      and(
        eq(Funnels.storeId, storeId),
        eq(context.taskId, taskId),
        eq(Transaction.kind, "reserve"),
      ),
    );
  }

  async requestWork(storeId: string, taskId: string, holdId: string) {
    const { query, context } = await this.receipts();
    return query.where(
      and(
        eq(Funnels.storeId, storeId),
        eq(context.taskId, taskId),
        eq(Transaction.kind, "reserve"),
        eq(RequestHolds.targetTransactionId, holdId),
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
