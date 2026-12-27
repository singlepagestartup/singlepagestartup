import { alias } from "drizzle-orm/pg-core";
import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNotNull,
  sql,
  type SQL,
  type SQLWrapper,
} from "drizzle-orm";
import { Table as Transaction } from "@sps/billing/models/transaction/backend/repository/database";
import { Table as WalletLinks } from "@sps/billing/relations/transactions-to-wallets/backend/repository/database";
import { walletParties as Wallets } from "@sps/billing/relations/transactions-to-wallets/backend/app/api/src/lib/repository";
import { Table as Execution } from "@sps/rbac/models/execution/backend/repository/database";
import { Table as ExecutionLinks } from "@sps/rbac/relations/executions-to-billing-module-transactions/backend/repository/database";
import { Table as ExecutionMessages } from "@sps/rbac/relations/executions-to-social-module-messages/backend/repository/database";
import { Table as ExecutionStages } from "@sps/rbac/relations/executions-to-crm-module-tasks-to-stages/backend/repository/database";
import { Table as Participants } from "@sps/rbac/relations/subjects-to-executions/backend/repository/database";
import { Table as ProviderConnections } from "@sps/rbac/relations/subjects-to-identities/backend/repository/database";
import { Table as Stage } from "@sps/crm/models/stage/backend/repository/database";
import { Table as TaskStage } from "@sps/crm/relations/tasks-to-stages/backend/repository/database";
import { Table as FundingOrders } from "@sps/ecommerce/relations/orders-to-billing-module-transactions/backend/repository/database";
import { Table as FundingAssignments } from "@sps/ecommerce/relations/stores-to-billing-module-wallets-to-billing-module-transactions/backend/repository/database";
import "reflect-metadata";
import { Table as Reservations } from "@sps/billing/relations/transactions-to-transactions/backend/repository/database";
import { Table as Order } from "@sps/ecommerce/models/order/backend/repository/database";
import { Table as FunnelTasks } from "@sps/crm/relations/funnels-to-tasks/backend/repository/database";
import { Table as StoreFunnels } from "@sps/ecommerce/relations/stores-to-crm-module-funnels/backend/repository/database";
import { injectFromBase, injectable } from "inversify";
import {
  activeRecord,
  DatabaseRepository,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/relations/subjects-to-billing-module-transactions/backend/repository/database";

import { Table as StoreAccounts } from "@sps/ecommerce/relations/stores-to-billing-module-wallets/backend/repository/database";
import { Table as Owners } from "@sps/rbac/relations/subjects-to-billing-module-wallets/backend/repository/database";
const Sender = alias(Owners, "work_sender");
const Recipient = alias(Owners, "work_recipient");
const OriginTransaction = alias(Transaction, "work_origin_transaction");
const ExecutionInput = alias(ExecutionMessages, "work_execution_input");
const OriginInput = alias(ExecutionMessages, "work_origin_input");
const ExecutionEvent = alias(ExecutionStages, "work_execution_event");
const OriginOrderLink = alias(FundingOrders, "work_origin_order_link");
const Reconciler = alias(Table, "work_resolving_subject");
const FundingProvider = alias(Owners, "work_funding_provider");
const SettlementProvider = alias(Table, "work_settlement_provider");
const RequestHolds = alias(Reservations, "work_request_hold");
const AdvanceRecipient = alias(Owners, "work_advance_recipient");

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  // Legacy creator links describe the original administrator, not the Store.
  // Read the accepted assignment even after that account has been retired.
  private personalParty(walletId: SQLWrapper, transactionId: SQLWrapper) {
    return sql`not exists (
      select 1 from ${FundingAssignments}
      join ${StoreAccounts} on ${StoreAccounts.id} = ${FundingAssignments.storesToBillingModuleWalletsId}
      where ${FundingAssignments.billingModuleTransactionId} = ${transactionId}
        and ${FundingAssignments.variant} = 'work-funding'
        and ${StoreAccounts.walletId} = ${walletId}
        and ${StoreAccounts.variant} in ('revenue', 'work-funding')
    )`;
  }

  private async taskContext(transactionId: SQLWrapper) {
    for (const table of [
      Transaction,
      Reservations,
      FundingAssignments,
      StoreAccounts,
      FundingOrders,
      Order,
      TaskStage,
      Stage,
      ExecutionLinks,
      ExecutionStages,
      ExecutionMessages,
      Execution,
    ]) {
      await trackRepositoryRead(table, this.db);
    }
    const rootId = sql<string>`coalesce(${Reservations.targetTransactionId}, ${OriginTransaction.id})`;
    const isRoot = sql`${Reservations.targetTransactionId} is null`;
    const taskId = sql<string>`coalesce(${TaskStage.taskId}, (${Order.fulfillmentWork} ->> 'taskId')::uuid)`;
    const executionUsesStageBudget = sql`${Execution.budget} ->> 'scope' = 'stage'`;
    const budgetStageId = sql<string | null>`
      case when ${executionUsesStageBudget} then ${TaskStage.stageId}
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
        providerIdentityId: Execution.providerIdentityId,
        providerMode: Execution.providerMode,
        stageId: Stage.key,
        eventId: sql<string | null>`
          coalesce(${ExecutionEvent.crmModuleTaskStageId}, ${OriginInput.socialModuleMessageId}, ${ExecutionInput.socialModuleMessageId})
        `.as("work_origin_event_id"),
        budget: sql<string | null>`
          case when ${executionUsesStageBudget} then (${Execution.budget} ->> 'stageAmount')::numeric(44,18)
            else (${Execution.budget} ->> 'taskAmount')::numeric(44,18)
          end
        `.as("work_origin_budget"),
        runBudget: sql<string | null>`
          (${Execution.budget} ->> 'runAmount')::numeric(44,18)
        `.as("work_origin_run_budget"),
      })
      .from(OriginTransaction)
      .leftJoin(
        Reservations,
        and(
          activeRecord(Reservations),
          eq(Reservations.sourceTransactionId, OriginTransaction.id),
          eq(Reservations.variant, "settlement"),
        ),
      )
      .leftJoin(
        ExecutionLinks,
        and(
          activeRecord(ExecutionLinks),
          eq(ExecutionLinks.billingModuleTransactionId, rootId),
          eq(ExecutionLinks.variant, "reservation"),
        ),
      )
      .leftJoin(
        Execution,
        and(
          activeRecord(Execution),
          eq(Execution.id, ExecutionLinks.executionId),
        ),
      )
      .leftJoin(
        ExecutionStages,
        and(
          activeRecord(ExecutionStages),
          eq(ExecutionStages.executionId, Execution.id),
          eq(ExecutionStages.variant, "origin-stage"),
        ),
      )
      .leftJoin(
        TaskStage,
        and(
          activeRecord(TaskStage),
          eq(TaskStage.id, ExecutionStages.crmModuleTaskStageId),
        ),
      )
      .leftJoin(
        ExecutionEvent,
        and(
          activeRecord(ExecutionEvent),
          eq(ExecutionEvent.executionId, Execution.id),
          eq(ExecutionEvent.variant, "event"),
        ),
      )
      .leftJoin(
        OriginInput,
        and(
          activeRecord(OriginInput),
          eq(OriginInput.executionId, Execution.id),
          eq(OriginInput.variant, "origin-input"),
        ),
      )
      .leftJoin(
        ExecutionInput,
        and(
          activeRecord(ExecutionInput),
          eq(ExecutionInput.executionId, Execution.id),
          eq(ExecutionInput.variant, "input"),
        ),
      )
      .leftJoin(
        OriginOrderLink,
        and(
          activeRecord(OriginOrderLink),
          eq(OriginOrderLink.transactionId, rootId),
          eq(OriginOrderLink.variant, "work-funding"),
        ),
      )
      .leftJoin(
        Order,
        and(activeRecord(Order), eq(Order.id, OriginOrderLink.orderId)),
      )
      .leftJoin(Stage, and(activeRecord(Stage), eq(Stage.id, budgetStageId)))
      .where(
        and(
          activeRecord(OriginTransaction),
          eq(OriginTransaction.id, transactionId),
          sql`${taskId} is not null`,
        ),
      )
      .as("work_task_context");
  }

  // A legacy creator link must never identify the Store as a person.
  private nonSettlementAccount(walletId: SQLWrapper) {
    return sql`not exists (
      select 1 from ${StoreAccounts}
      where ${StoreAccounts.walletId} = ${walletId}
        and ${StoreAccounts.variant} <> 'servicing'
    )`;
  }

  async transactionParticipants(transactionIds: string[]) {
    if (!transactionIds.length) {
      return [];
    }

    for (const table of [
      Transaction,
      WalletLinks,
      Owners,
      StoreAccounts,
      FunnelTasks,
      StoreFunnels,
    ]) {
      await trackRepositoryRead(table, this.db);
    }
    const context = await this.taskContext(Transaction.id);

    return this.db
      .selectDistinct({
        transactionId: Transaction.id,
        storeId: StoreFunnels.storeId,
        senderId: Sender.subjectId,
        recipientId: Recipient.subjectId,
        advanceRecipientId: AdvanceRecipient.subjectId,
      })
      .from(Transaction)
      .leftJoin(Wallets, eq(Wallets.transactionId, Transaction.id))
      .leftJoinLateral(context, sql`true`)
      .leftJoin(
        Sender,
        and(
          activeRecord(Sender),
          this.nonSettlementAccount(Wallets.senderWalletId),
          eq(Sender.billingModuleWalletId, Wallets.senderWalletId),
        ),
      )
      .leftJoin(
        Recipient,
        and(
          activeRecord(Recipient),
          this.nonSettlementAccount(Wallets.recipientWalletId),
          eq(Recipient.billingModuleWalletId, Wallets.recipientWalletId),
        ),
      )
      .leftJoin(
        AdvanceRecipient,
        and(
          activeRecord(AdvanceRecipient),
          eq(
            AdvanceRecipient.billingModuleWalletId,
            Wallets.advanceRecipientWalletId,
          ),
        ),
      )
      .leftJoin(
        FunnelTasks,
        and(
          activeRecord(FunnelTasks),
          eq(FunnelTasks.taskId, context.taskId),
          eq(FunnelTasks.variant, "primary"),
        ),
      )
      .leftJoin(
        StoreFunnels,
        and(
          activeRecord(StoreFunnels),
          eq(StoreFunnels.funnelId, FunnelTasks.funnelId),
        ),
      )
      .where(
        and(activeRecord(Transaction), inArray(Transaction.id, transactionIds)),
      );
  }

  private async receipts() {
    await this.trackRead();
    for (const table of [
      Transaction,
      WalletLinks,
      Reservations,
      FundingOrders,
      FundingAssignments,
      Participants,
      ProviderConnections,
      FunnelTasks,
      StoreFunnels,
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
          storeId: StoreFunnels.storeId,
          actorId: Table.subjectId,
          senderId: Sender.subjectId,
          recipientId: Recipient.subjectId,
          operationKey: Table.operationKey,
          advanceRecipientId: AdvanceRecipient.subjectId,
          workFunding: Table.workFunding,
          providerWork: Table.providerWork,
          executionId: context.executionId,
          providerMode: context.providerMode,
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
            activeRecord(Table),
            activeRecord(Transaction),
            eq(Table.transactionId, Transaction.id),
            eq(Table.variant, "work"),
          ),
        )
        .innerJoinLateral(context, sql`true`)
        .innerJoin(Wallets, eq(Wallets.transactionId, Transaction.id))
        .leftJoin(
          FundingOrders,
          and(
            activeRecord(FundingOrders),
            eq(FundingOrders.transactionId, Transaction.id),
            eq(FundingOrders.variant, "work-funding"),
          ),
        )
        .leftJoin(
          FundingAssignments,
          and(
            activeRecord(FundingAssignments),
            eq(FundingAssignments.billingModuleTransactionId, Transaction.id),
            eq(FundingAssignments.variant, "work-funding"),
          ),
        )
        .leftJoin(
          Participants,
          and(
            activeRecord(Participants),
            eq(Participants.executionId, context.executionId),
            eq(Participants.variant, "executor"),
            eq(Participants.origin, true),
          ),
        )
        .leftJoin(
          ProviderConnections,
          and(
            activeRecord(ProviderConnections),
            eq(ProviderConnections.id, context.providerConnectionId),
            eq(ProviderConnections.subjectId, Participants.subjectId),
            eq(ProviderConnections.identityId, context.providerIdentityId),
            inArray(ProviderConnections.variant, [
              "provider-connection",
              "provider-connection-history",
            ]),
          ),
        )
        .leftJoin(
          Reconciler,
          and(
            activeRecord(Reconciler),
            eq(Reconciler.transactionId, Transaction.id),
            eq(Reconciler.variant, "reconciler"),
          ),
        )
        .leftJoin(
          FundingProvider,
          and(
            activeRecord(FundingProvider),
            eq(FundingProvider.billingModuleWalletId, Wallets.providerWalletId),
          ),
        )
        .leftJoin(
          SettlementProvider,
          and(
            activeRecord(SettlementProvider),
            eq(SettlementProvider.transactionId, Transaction.id),
            eq(SettlementProvider.variant, "settlement-provider"),
          ),
        )
        .leftJoin(
          RequestHolds,
          and(
            activeRecord(RequestHolds),
            eq(RequestHolds.sourceTransactionId, Transaction.id),
            eq(RequestHolds.variant, "request-hold"),
          ),
        )
        .leftJoin(
          Sender,
          and(
            activeRecord(Sender),
            eq(Sender.billingModuleWalletId, Wallets.senderWalletId),
            this.personalParty(
              Wallets.senderWalletId,
              sql`coalesce(${context.reservationId},${Wallets.transactionId})`,
            ),
          ),
        )
        .leftJoin(
          Recipient,
          and(
            activeRecord(Recipient),
            eq(Recipient.billingModuleWalletId, Wallets.recipientWalletId),
            this.personalParty(
              Wallets.recipientWalletId,
              sql`coalesce(${context.reservationId},${Wallets.transactionId})`,
            ),
          ),
        )
        .leftJoin(
          AdvanceRecipient,
          and(
            activeRecord(AdvanceRecipient),
            eq(
              AdvanceRecipient.billingModuleWalletId,
              Wallets.advanceRecipientWalletId,
            ),
          ),
        )
        .innerJoin(
          FunnelTasks,
          and(
            activeRecord(FunnelTasks),
            eq(FunnelTasks.taskId, context.taskId),
            eq(FunnelTasks.variant, "primary"),
          ),
        )
        .innerJoin(
          StoreFunnels,
          and(
            activeRecord(StoreFunnels),
            eq(StoreFunnels.funnelId, FunnelTasks.funnelId),
          ),
        ),
    };
  }

  async principals(transactionId: string) {
    for (const table of [WalletLinks, Owners, FunnelTasks, StoreFunnels]) {
      await trackRepositoryRead(table, this.db);
    }
    const context = await this.taskContext(Wallets.transactionId);
    const [row] = await this.db
      .select({
        senderId: Sender.subjectId,
        recipientId: Recipient.subjectId,
        storeId: StoreFunnels.storeId,
        providerSubjectId: FundingProvider.subjectId,
      })
      .from(Wallets)
      .innerJoinLateral(context, sql`true`)
      .leftJoin(
        FundingProvider,
        and(
          activeRecord(FundingProvider),
          eq(FundingProvider.billingModuleWalletId, Wallets.providerWalletId),
        ),
      )
      .leftJoin(
        Sender,
        and(
          activeRecord(Sender),
          eq(Sender.billingModuleWalletId, Wallets.senderWalletId),
          this.personalParty(
            Wallets.senderWalletId,
            sql`coalesce(${context.reservationId},${Wallets.transactionId})`,
          ),
        ),
      )
      .leftJoin(
        Recipient,
        and(
          activeRecord(Recipient),
          eq(Recipient.billingModuleWalletId, Wallets.recipientWalletId),
          this.personalParty(
            Wallets.recipientWalletId,
            sql`coalesce(${context.reservationId},${Wallets.transactionId})`,
          ),
        ),
      )
      .innerJoin(
        FunnelTasks,
        and(
          activeRecord(FunnelTasks),
          eq(FunnelTasks.taskId, context.taskId),
          eq(FunnelTasks.variant, "primary"),
        ),
      )
      .innerJoin(
        StoreFunnels,
        and(
          activeRecord(StoreFunnels),
          eq(StoreFunnels.funnelId, FunnelTasks.funnelId),
        ),
      )
      .where(eq(Wallets.transactionId, transactionId))
      .for("key share", { of: [StoreFunnels] });
    return row;
  }

  async byKey(storeId: string, key: string) {
    const { query } = await this.receipts();
    const [row] = await query
      .where(
        and(eq(StoreFunnels.storeId, storeId), eq(Table.operationKey, key)),
      )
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
        storeId ? eq(StoreFunnels.storeId, storeId) : undefined,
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
          eq(StoreFunnels.storeId, storeId),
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
    const { query, context } = await this.receipts();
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
            activeRecord(FunnelTasks),
            eq(FunnelTasks.taskId, anchorContext.taskId),
            eq(FunnelTasks.variant, "primary"),
          ),
        )
        .innerJoin(
          StoreFunnels,
          and(
            activeRecord(StoreFunnels),
            eq(StoreFunnels.funnelId, FunnelTasks.funnelId),
          ),
        )
        .where(
          and(
            activeRecord(anchor),
            eq(StoreFunnels.storeId, storeId),
            eq(anchor.id, before),
          ),
        );
      earlier = sql`(${Transaction.createdAt}, ${Transaction.id}) < (${timestamp})`;
    }
    return query
      .where(
        and(
          eq(StoreFunnels.storeId, storeId),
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
        eq(StoreFunnels.storeId, storeId),
        eq(context.taskId, taskId),
        eq(Transaction.kind, "reserve"),
      ),
    );
  }

  async requestWork(storeId: string, taskId: string, holdId: string) {
    const { query, context } = await this.receipts();
    return query.where(
      and(
        eq(StoreFunnels.storeId, storeId),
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
    const { query, context } = await this.receipts();
    return query
      .where(
        and(
          isNotNull(context.executionId),
          storeId ? eq(StoreFunnels.storeId, storeId) : undefined,
          eligible,
        ),
      )
      .orderBy(Table.updatedAt, Transaction.id)
      .limit(limit);
  }
}
