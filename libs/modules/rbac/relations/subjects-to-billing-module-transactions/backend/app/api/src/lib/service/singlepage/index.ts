import "reflect-metadata";
import Decimal from "decimal.js";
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
import { createModules } from "@sps/rbac/backend/app/api/src/lib/modules";
import { v5 as uuidFromKey } from "uuid";
import { inject, injectable } from "inversify";
import {
  CRUDService,
  DI,
  withConsistencySnapshot,
  type FindServiceProps,
} from "@sps/shared-backend-api";
import {
  Table,
  selectSchema,
} from "@sps/rbac/relations/subjects-to-billing-module-transactions/backend/repository/database";
import { createService as createTransactionWallets } from "@sps/billing/relations/transactions-to-wallets/backend/app/api/src/lib/bootstrap";
import type { Service as TransactionWallets } from "@sps/billing/relations/transactions-to-wallets/backend/app/api/src/lib/service/singlepage";
import { createService as createTransactions } from "@sps/billing/models/transaction/backend/app/api/src/lib/bootstrap";
import type { ITransactionReceipt } from "@sps/billing/models/transaction/sdk/model";
import type {
  IModel,
  ISubjectTransactionParticipants,
  IWorkReceipt,
} from "@sps/rbac/relations/subjects-to-billing-module-transactions/sdk/model";
import { Repository } from "../../repository";

type ReceiptRow = Awaited<
  ReturnType<Service["receiptByTransactionIds"]>
>[number];
const Money = Decimal.clone({ precision: 64 });

@injectable()
export class Service extends CRUDService<IModel> {
  declare repository: Repository;
  constructor(@inject(DI.IRepository) repository: Repository) {
    super(repository);
  }

  private assertOrdinaryWrite(data: Record<string, unknown>) {
    if (data.variant === "journal" || data.variant === "journal-command")
      throw new Error("Permission error. Use a journal operation");
  }
  protected override async insert(data: Record<string, unknown>) {
    this.assertOrdinaryWrite(data);
    return super.insert(data);
  }
  override async update(props: { id: string; data: Partial<IModel> }) {
    this.assertOrdinaryWrite(props.data);
    return super.update(props);
  }

  journalLinks(subjectId: string) {
    return this.repository.journalLinks([subjectId]);
  }
  recordJournalCommand(
    subjectId: string,
    transactionId: string,
    operationKey: string,
    owner: boolean,
  ) {
    return this.repository.insertJournalLink({
      subjectId,
      transactionId,
      operationKey,
      variant: owner ? "journal" : "journal-command",
    });
  }

  async recordInitiator(subjectId: string, transactionId: string) {
    return this.create({
      data: { variant: "initiator", transactionId, subjectId },
    });
  }

  async initiators(transactionIds: string[]) {
    if (!transactionIds.length) {
      return new Map<string, string>();
    }
    const rows = await this.find({
      params: {
        filters: {
          and: [
            { column: "variant", method: "eq", value: "initiator" },
            {
              column: "transactionId",
              method: "inArray",
              value: transactionIds,
            },
          ],
        },
      },
    });
    return new Map(rows.map((row) => [row.transactionId, row.subjectId]));
  }

  async findParticipants(
    props?: FindServiceProps,
  ): Promise<ISubjectTransactionParticipants[]> {
    return withConsistencySnapshot(async () => {
      const records = await this.find(props);
      const associations = await this.transactionParticipants(
        records.map((row) => row.transactionId),
      );
      const rows = new Map(associations.map((row) => [row.transactionId, row]));
      return records.map((record) => {
        const row = rows.get(record.transactionId);
        const work = record.variant === "work" ? row : undefined;
        return {
          ...selectSchema.parse(record),
          storeId: work?.storeId ?? null,
          senderId: row?.senderId ?? null,
          recipientId: row?.recipientId ?? null,
          advanceRecipientId: work?.advanceRecipientId ?? null,
        };
      });
    });
  }
  async record({
    storeId,
    data,
  }: {
    storeId: string;
    data: typeof Table.$inferInsert & {
      operationKey: string;
      senderId: string | null;
      recipientId: string | null;
      providerSubjectId?: string;
    };
  }) {
    if (data.providerWork) {
      throw new Error(
        "Validation error. Record provider work through the execution reservation",
      );
    }
    const { senderId, recipientId, providerSubjectId, ...record } = data;
    const parties = await this.principals(record.transactionId);
    if (
      !parties ||
      parties.storeId !== storeId ||
      senderId !== parties.senderId ||
      recipientId !== parties.recipientId ||
      (providerSubjectId ?? null) !== parties.providerSubjectId
    )
      throw new Error(
        "Conflict error. The funding store and posted wallets must match the authorized parties",
      );
    // The same Store and operation key must resolve to one receipt under concurrent retries.
    return this.create({
      data: {
        ...record,
        variant: "work",
        id: uuidFromKey(record.operationKey, storeId),
      },
    });
  }

  private async withTransactions(rows: ReceiptRow[]) {
    if (!rows.length) {
      return [];
    }
    const ids = [...new Set(rows.map((row) => row.transactionId))];
    const transactions = await createTransactions(this.appAssembly).findReceipt(
      {
        params: {
          filters: { and: [{ column: "id", method: "inArray", value: ids }] },
        },
      },
    );
    const byId = new Map(
      transactions.map((transaction) => [transaction.id, transaction]),
    );
    return rows.map((row) => {
      const transaction = byId.get(row.transactionId);
      if (!transaction) {
        throw new Error(
          "Data integrity error. Work receipt transaction is missing",
        );
      }
      return { row, transaction };
    });
  }

  private async receipts(rows: ReceiptRow[]) {
    const records = await this.withTransactions(rows);
    return records.map(({ row, transaction }) =>
      this.receipt(row, transaction),
    );
  }

  protected receipt(
    row: ReceiptRow,
    transaction: ITransactionReceipt,
  ): IWorkReceipt & {
    executionId: string | null;
    subjectTransactionId: string;
  } {
    const {
      transactionId: _transactionId,
      transactionCreatedAt: _transactionCreatedAt,
      subjectTransactionUpdatedAt: _subjectTransactionUpdatedAt,
      workFunding,
      providerWork: recordedProviderWork,
      providerMode,
      resolutionActorId,
      providerExecutorId,
      connectionId,
      settlementProviderSubjectId,
      providerSubjectId,
      orderId,
      assignmentId,
      requestHoldId,
      operationKey,
      ...fields
    } = row;
    if (!operationKey)
      throw new Error(
        "Data integrity error. Work receipt has no operation key",
      );
    let funding: IWorkReceipt["workFunding"] = null;
    if (workFunding) {
      if (
        transaction.fundingPrecision === null ||
        (row.providerWalletId && !providerSubjectId)
      )
        throw new Error(
          "Data integrity error. Accepted work funding is incomplete",
        );
      funding = {
        payer: workFunding.payer,
        ...(workFunding.actualCost && { actualCost: true }),
        ...(requestHoldId && { requestHoldId }),
        ...(orderId && { orderId }),
        ...(assignmentId && { assignmentId }),
        payerWalletId: row.senderWalletId,
        recipientWalletId: row.recipientWalletId,
        precision: transaction.fundingPrecision,
        ...(providerSubjectId &&
          row.providerWalletId && {
            provider: {
              subjectId: providerSubjectId,
              walletId: row.providerWalletId,
            },
          }),
      };
    }
    const providerWork = fields.executionId ? recordedProviderWork : null;
    if (providerWork?.resolution && !resolutionActorId) {
      throw new Error("Data integrity error. Work resolution has no author");
    }
    if (
      providerWork &&
      ((providerWork.providerMode ?? "identity") !== providerMode ||
        (providerMode === "identity" && !connectionId))
    ) {
      throw new Error(
        "Conflict error. Provider receipt has no matching execution",
      );
    }
    const resolution = providerWork?.resolution;
    return {
      ...transaction,
      ...fields,
      providerWork: providerWork && {
        ...providerWork,
        executorId: providerExecutorId ?? undefined,
        connectionId: connectionId ?? undefined,
        resolution:
          resolution && resolutionActorId
            ? { ...resolution, actorId: resolutionActorId }
            : undefined,
      },
      operationKey,
      workFunding: funding,
      settlement: transaction.settlement && {
        ...transaction.settlement,
        ...(settlementProviderSubjectId && {
          providerSubjectId: settlementProviderSubjectId,
        }),
      },
    };
  }
  async updateProviderWork(
    storeId: string,
    executionId: string,
    transactionId: string,
    update: (
      previous: IWorkReceipt["providerWork"],
    ) => NonNullable<IWorkReceipt["providerWork"]>,
  ) {
    const rows = await this.receiptByTransactionIds(storeId, [transactionId]);
    const [row] = rows;
    if (
      !executionId ||
      rows.length !== 1 ||
      !row ||
      row.executionId !== executionId
    ) {
      throw new Error(
        "Conflict error. Provider reservation requires its execution",
      );
    }
    const [receipt] = await this.receipts([row]);
    if (
      receipt.kind !== "reserve" ||
      receipt.purpose === "customer-work-hold"
    ) {
      throw new Error(
        "Conflict error. Provider work requires an execution reservation",
      );
    }
    const { executorId, connectionId, resolution, ...details } = update(
      receipt.providerWork,
    );
    if (
      (details.providerMode ?? "identity") !== row.providerMode ||
      (row.providerMode === "identity" &&
        (!row.connectionId || !row.providerExecutorId)) ||
      (connectionId ?? null) !== row.connectionId ||
      (executorId ?? null) !== row.providerExecutorId
    ) {
      throw new Error(
        "Conflict error. The provider connection must belong to the execution's executor",
      );
    }
    const storedResolution =
      resolution && (({ actorId, ...statement }) => statement)(resolution);
    if (
      resolution &&
      resolution.actorId !== receipt.providerWork?.resolution?.actorId
    ) {
      const [link] = await super.find({
        params: {
          filters: {
            and: [
              { column: "transactionId", method: "eq", value: receipt.id },
              { column: "variant", method: "eq", value: "reconciler" },
            ],
          },
        },
      });
      if (link) {
        await this.update({
          id: link.id,
          data: { subjectId: resolution.actorId },
        });
      } else {
        await this.create({
          data: {
            transactionId: receipt.id,
            variant: "reconciler",
            subjectId: resolution.actorId,
          },
        });
      }
    }
    const data = {
      providerWork: { ...details, resolution: storedResolution },
      updatedAt: new Date(),
    } satisfies Partial<typeof Table.$inferInsert>;
    await this.update({ id: receipt.subjectTransactionId, data });
  }
  async byKey(storeId: string, key: string) {
    const row = await this.receiptByKey(storeId, key);
    if (!row) {
      return undefined;
    }
    const [receipt] = await this.receipts([row]);
    return receipt;
  }
  async history(storeId: string, before?: string, taskId?: string) {
    const rows = await this.receiptHistory(storeId, before, taskId, 101);
    const items = await this.receipts(rows.slice(0, 100));
    return {
      items,
      nextCursor: rows.length > 100 ? items[items.length - 1].id : null,
    };
  }
  async forWalletHistory(transactionIds: string[]) {
    const rows = await this.receiptByTransactionIds(undefined, transactionIds);
    return this.receipts(rows);
  }
  async byTransactionIds(storeId: string, transactionIds: string[]) {
    const rows = await this.receiptByTransactionIds(storeId, transactionIds);
    return this.receipts(rows);
  }
  async forTasks(
    storeId: string,
    taskIds: string[],
    filters?: { senderId?: string; settledOnly?: boolean },
  ) {
    const rows = await this.receiptForTasks(storeId, taskIds, {
      senderId: filters?.senderId,
      purposes: [
        "agent-work",
        "agent-work-payout",
        "customer-work-hold",
        "customer-work-payment",
      ],
      ...(filters?.settledOnly && { kind: "reserve", state: "settled" }),
    });
    return this.receipts(rows);
  }
  async requestWork(storeId: string, taskId: string, holdId: string) {
    const rows = await this.receiptRequestWork(storeId, taskId, holdId);
    return this.receipts(rows);
  }

  async budgetCommitted(
    storeId: string,
    taskId: string,
    currencyId: string,
    eventId?: string,
    stageId?: string,
  ) {
    const rows = await this.receiptReservations(storeId, taskId);
    const records = await this.withTransactions(rows);
    let committed = new Money(0);
    let stageCommitted = new Money(0);
    let runCommitted = new Money(0);
    const committedIds = new Set<string>();
    const stageTransactionIds = new Set<string>();
    const runTransactionIds = new Set<string>();
    for (const { row, transaction } of records) {
      if (
        transaction.currencyId !== currencyId ||
        transaction.purpose === "customer-work-hold" ||
        (transaction.state !== "held" && transaction.state !== "settled")
      ) {
        continue;
      }
      const amount =
        transaction.state === "held"
          ? transaction.amount
          : transaction.settlement?.workAmount;
      if (!amount) {
        continue;
      }
      if (!committedIds.has(transaction.id)) {
        committed = committed.plus(amount);
        committedIds.add(transaction.id);
      }
      if (
        !stageTransactionIds.has(transaction.id) &&
        (row.stageId === null || row.stageId === stageId)
      ) {
        stageCommitted = stageCommitted.plus(amount);
        stageTransactionIds.add(transaction.id);
      }
      if (
        !runTransactionIds.has(transaction.id) &&
        eventId &&
        eventId === row.eventId
      ) {
        runCommitted = runCommitted.plus(amount);
        runTransactionIds.add(transaction.id);
      }
    }
    return {
      committed: committed.toFixed(),
      stageCommitted: stageCommitted.toFixed(),
      runCommitted: runCommitted.toFixed(),
    };
  }

  workReceiptProjection(alias: string) {
    return this.repository.workReceiptProjection(alias);
  }

  protected reconciliationFilter(
    now: number,
    Table: ReturnType<Service["workReceiptProjection"]>["records"],
  ) {
    const checkedBefore = new Date(now - 10 * 60_000);
    const dispatchedBefore = new Date(now - 3 * 60_000);
    return sql`(${Table.providerWork} ->> 'reconcileRequested' = 'true'
        OR ${Table.providerWork} ->> 'state' IN ('received','settled')
        OR (${Table.providerWork} ->> 'state' = 'unknown' AND (
          ${Table.providerWork} ->> 'resolution' IS NOT NULL
          OR (${Table.providerWork} ->> 'provider' = 'openrouter'
            AND ${Table.providerWork} ->> 'providerRequestId' IS NOT NULL
            AND (${Table.providerWork} ->> 'checkedAt' IS NULL OR ${Table.updatedAt} < ${checkedBefore.toISOString()}::timestamptz))))
        OR (${Table.providerWork} ->> 'state' = 'dispatching' AND ${Table.updatedAt} < ${dispatchedBefore.toISOString()}::timestamptz))`;
  }
  async pendingReconciliations(limit: number, storeId?: string) {
    const rows = await this.receiptPendingReconciliations(
      limit,
      storeId,
      Date.now(),
    );
    return this.receipts(rows);
  }

  private async receiptServices() {
    const { createServices } =
      await import("@sps/rbac/backend/app/api/src/lib/services");
    return this.appAssembly.getOrCreate(createServices);
  }

  // Legacy creator links describe the original administrator, not the Store.
  // Read the accepted assignment even after that account has been retired.
  private async accountPredicates() {
    const { ecommerce } = this.appAssembly.getOrCreate(createModules);
    const FundingAssignmentsSource =
      ecommerce.storesToBillingModuleWalletsToBillingModuleTransactions.ledgerProjection(
        "archived_funding_assignments",
      );
    const StoreAccountsSource =
      ecommerce.storesToBillingModuleWallets.ledgerProjection(
        "archived_store_accounts",
      );
    await Promise.all([
      FundingAssignmentsSource.track(),
      StoreAccountsSource.track(),
    ]);

    const FundingAssignments = FundingAssignmentsSource.records;
    const StoreAccounts = StoreAccountsSource.records;
    const personalParty = (walletId: SQLWrapper, transactionId: SQLWrapper) => {
      return sql`not exists (
      select 1 from ${FundingAssignments}
      join ${StoreAccounts} on ${StoreAccounts.id} = ${FundingAssignments.storesToBillingModuleWalletsId}
      where ${FundingAssignments.billingModuleTransactionId} = ${transactionId}
        and ${FundingAssignments.variant} = 'work-funding'
        and ${StoreAccounts.walletId} = ${walletId}
        and ${StoreAccounts.variant} in ('revenue', 'work-funding')
    )`;
    };

    // A legacy creator link must never identify the Store as a person.
    const nonSettlementAccount = (walletId: SQLWrapper) => {
      return sql`not exists (
      select 1 from ${StoreAccounts}
      where ${StoreAccounts.walletId} = ${walletId}
        and ${StoreAccounts.variant} <> 'servicing'
    )`;
    };

    return { personalParty, nonSettlementAccount };
  }

  private async workContext(transactionId: SQLWrapper, lockStore = false) {
    const rbac = await this.receiptServices();
    const { billing, crm, ecommerce } =
      this.appAssembly.getOrCreate(createModules);
    const ReservationsSource =
      billing.transactionsToTransactions.readProjection("work_reservations");

    const OrderSource = ecommerce.order.workOriginProjection("work_order");
    const TaskStageSource = crm.tasksToStages.readProjection("work_task_stage");
    const StageSource = crm.stage.readProjection("work_stage");
    const ExecutionLinksSource =
      rbac.executionsToBillingModuleTransactions.readProjection(
        "work_execution_links",
      );
    const ExecutionStagesSource =
      rbac.executionsToCrmModuleTasksToStages.readProjection(
        "work_execution_stages",
      );

    const ExecutionSource = rbac.execution.readProjection("work_execution");
    await Promise.all([
      ReservationsSource.track(),
      OrderSource.track(),
      TaskStageSource.track(),
      StageSource.track(),
      ExecutionLinksSource.track(),
      ExecutionStagesSource.track(),
      ExecutionSource.track(),
    ]);
    const originTransactionSource = createTransactions(
      this.appAssembly,
    ).readProjection("work_origin_transaction");
    await originTransactionSource.track();
    const OriginTransaction = originTransactionSource.records;
    const inputs = rbac.executionsToSocialModuleMessages.readProjection(
      "work_execution_input",
    );
    await inputs.track();
    const ExecutionInput = inputs.records;
    const originInputSource =
      rbac.executionsToSocialModuleMessages.readProjection("work_origin_input");
    await originInputSource.track();
    const OriginInput = originInputSource.records;
    const executionEventSource =
      rbac.executionsToCrmModuleTasksToStages.readProjection(
        "work_execution_event",
      );
    await executionEventSource.track();
    const ExecutionEvent = executionEventSource.records;
    const orderLinks =
      ecommerce.ordersToBillingModuleTransactions.readProjection(
        "work_origin_order_link",
      );
    await orderLinks.track();
    const OriginOrderLink = orderLinks.records;

    const Reservations = ReservationsSource.records;

    const Order = OrderSource.records;
    const TaskStage = TaskStageSource.records;
    const Stage = StageSource.records;
    const ExecutionLinks = ExecutionLinksSource.records;
    const ExecutionStages = ExecutionStagesSource.records;
    const Execution = ExecutionSource.records;
    const rootId = sql<string>`coalesce(${Reservations.targetTransactionId}, ${OriginTransaction.id})`;
    const isRoot = sql`${Reservations.targetTransactionId} is null`;
    const taskId = sql<
      string | null
    >`coalesce(${TaskStage.taskId}, (${Order.fulfillmentWork} ->> 'taskId')::uuid)`;
    const { FunnelTasks, StoreFunnels } = await this.storeContext();
    const accountSource =
      ecommerce.storesToBillingModuleWallets.ledgerProjection(
        "work_origin_account",
      );
    const assignmentSource =
      ecommerce.storesToBillingModuleWalletsToBillingModuleTransactions.readProjection(
        "work_origin_funding",
      );
    await Promise.all([accountSource.track(), assignmentSource.track()]);
    const Account = accountSource.records;
    const Assignment = assignmentSource.records;
    const directWork = sql`${Execution.budget} ->> 'scope' = 'message' and ${Execution.assignmentRevision} is null and ${ExecutionInput.socialModuleMessageId} is not null`;
    const lock = lockStore ? sql`for key share` : sql``;
    // A direct payment and its payout both belong to the Store that funded the reservation.
    const storeId = sql<string>`case
      when ${directWork} then (
        select ${Account.storeId} from ${Assignment}
        join ${Account} on ${Account.id} = ${Assignment.storesToBillingModuleWalletsId}
        where ${Assignment.billingModuleTransactionId} = ${rootId}
          and ${Assignment.variant} = 'work-funding' and ${Account.variant} = 'work-funding'
        ${lock}
      )
      when ${taskId} is not null then (
        select ${StoreFunnels.storeId} from ${FunnelTasks}
        join ${StoreFunnels} on ${StoreFunnels.funnelId} = ${FunnelTasks.funnelId}
        where ${FunnelTasks.taskId} = ${taskId} and ${FunnelTasks.variant} = 'primary'
        ${lock}
      ) end`;
    const executionUsesStageBudget = sql`${Execution.budget} ->> 'scope' = 'stage'`;
    const budgetStageId = sql<string | null>`
      case when ${executionUsesStageBudget} then ${TaskStage.stageId}
      end
    `;
    return this.readQueries
      .selectDistinct({
        storeId: storeId.as("work_origin_store_id"),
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
      .leftJoin(Execution, and(eq(Execution.id, ExecutionLinks.executionId)))
      .leftJoin(
        ExecutionStages,
        and(
          eq(ExecutionStages.executionId, Execution.id),
          eq(ExecutionStages.variant, "origin-stage"),
        ),
      )
      .leftJoin(
        TaskStage,
        and(eq(TaskStage.id, ExecutionStages.crmModuleTaskStageId)),
      )
      .leftJoin(
        ExecutionEvent,
        and(
          eq(ExecutionEvent.executionId, Execution.id),
          eq(ExecutionEvent.variant, "event"),
        ),
      )
      .leftJoin(
        OriginInput,
        and(
          eq(OriginInput.executionId, Execution.id),
          eq(OriginInput.variant, "origin-input"),
        ),
      )
      .leftJoin(
        ExecutionInput,
        and(
          eq(ExecutionInput.executionId, Execution.id),
          eq(ExecutionInput.variant, "input"),
        ),
      )
      .leftJoin(
        OriginOrderLink,
        and(
          eq(OriginOrderLink.transactionId, rootId),
          eq(OriginOrderLink.variant, "work-funding"),
        ),
      )
      .leftJoin(Order, and(eq(Order.id, OriginOrderLink.orderId)))
      .leftJoin(Stage, and(eq(Stage.id, budgetStageId)))
      .where(
        and(
          eq(OriginTransaction.id, transactionId),
          sql`(${taskId} is not null or (${directWork}))`,
        ),
      )
      .as("work_origin_context");
  }

  private async storeContext() {
    const { crm, ecommerce } = this.appAssembly.getOrCreate(createModules);
    const FunnelTasksSource =
      crm.funnelsToTasks.readProjection("work_funnel_tasks");
    const StoreFunnelsSource =
      ecommerce.storesToCrmModuleFunnels.readProjection("work_store_funnels");

    await Promise.all([FunnelTasksSource.track(), StoreFunnelsSource.track()]);
    return {
      FunnelTasks: FunnelTasksSource.records,
      StoreFunnels: StoreFunnelsSource.records,
    };
  }

  private async walletContext() {
    const rbac = await this.receiptServices();
    const OwnersSource =
      rbac.subjectsToBillingModuleWallets.readProjection("work_sender");
    await OwnersSource.track();
    const recipientSource =
      rbac.subjectsToBillingModuleWallets.readProjection("work_recipient");
    await recipientSource.track();
    const fundingProviderSource =
      rbac.subjectsToBillingModuleWallets.readProjection(
        "work_funding_provider",
      );
    await fundingProviderSource.track();
    const advanceRecipientSource =
      rbac.subjectsToBillingModuleWallets.readProjection(
        "work_advance_recipient",
      );
    await advanceRecipientSource.track();
    return {
      Sender: OwnersSource.records,
      Recipient: recipientSource.records,
      FundingProvider: fundingProviderSource.records,
      AdvanceRecipient: advanceRecipientSource.records,
    };
  }

  private async transactionParticipants(transactionIds: string[]) {
    if (!transactionIds.length) {
      return [];
    }

    const { Sender, Recipient, AdvanceRecipient } = await this.walletContext();
    const walletLinks: TransactionWallets = createTransactionWallets(
      this.appAssembly,
    );
    const Wallets = await walletLinks.participantProjection(transactionIds);

    const { nonSettlementAccount } = await this.accountPredicates();
    const transaction = createTransactions(this.appAssembly).readProjection(
      "work_transaction",
    );
    await transaction.track();
    const Transaction = transaction.records;
    const context = await this.workContext(Transaction.id);

    return this.readQueries
      .selectDistinct({
        transactionId: sql<string>`${Transaction.id}`,
        storeId: context.storeId,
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
          nonSettlementAccount(Wallets.senderWalletId),
          eq(Sender.billingModuleWalletId, Wallets.senderWalletId),
        ),
      )
      .leftJoin(
        Recipient,
        and(
          nonSettlementAccount(Wallets.recipientWalletId),
          eq(Recipient.billingModuleWalletId, Wallets.recipientWalletId),
        ),
      )
      .leftJoin(
        AdvanceRecipient,
        and(
          eq(
            AdvanceRecipient.billingModuleWalletId,
            Wallets.advanceRecipientWalletId,
          ),
        ),
      )
      .where(inArray(Transaction.id, transactionIds));
  }

  private async workReceipts() {
    const rbac = await this.receiptServices();
    const { billing, ecommerce } = this.appAssembly.getOrCreate(createModules);
    const TableSource = this.workReceiptProjection("work_payments");
    const TransactionSource = createTransactions(
      this.appAssembly,
    ).readProjection("work_transaction");
    const FundingOrdersSource =
      ecommerce.ordersToBillingModuleTransactions.readProjection(
        "work_funding_orders",
      );
    const FundingAssignmentsSource =
      ecommerce.storesToBillingModuleWalletsToBillingModuleTransactions.readProjection(
        "work_funding_assignments",
      );
    const ParticipantsSource =
      rbac.subjectsToExecutions.readProjection("work_participants");
    const ProviderConnectionsSource =
      rbac.subjectsToIdentities.providerReceiptProjection(
        "work_provider_connections",
      );
    await Promise.all([
      TableSource.track(),
      TransactionSource.track(),
      FundingOrdersSource.track(),
      FundingAssignmentsSource.track(),
      ParticipantsSource.track(),
      ProviderConnectionsSource.track(),
    ]);
    const reconcilerSource = this.readProjection("work_resolving_subject");
    await reconcilerSource.track();
    const Reconciler = reconcilerSource.records;
    const settlementProviderSource = this.readProjection(
      "work_settlement_provider",
    );
    await settlementProviderSource.track();
    const SettlementProvider = settlementProviderSource.records;
    const requestHoldsSource =
      billing.transactionsToTransactions.readProjection("work_request_hold");
    await requestHoldsSource.track();
    const RequestHolds = requestHoldsSource.records;
    const Table = TableSource.records;
    const Transaction = TransactionSource.records;
    const FundingOrders = FundingOrdersSource.records;
    const FundingAssignments = FundingAssignmentsSource.records;
    const Participants = ParticipantsSource.records;
    const ProviderConnections = ProviderConnectionsSource.records;
    const { Sender, Recipient, AdvanceRecipient, FundingProvider } =
      await this.walletContext();
    const walletLinks: TransactionWallets = createTransactionWallets(
      this.appAssembly,
    );
    const Wallets = await walletLinks.participantProjection();

    const { personalParty } = await this.accountPredicates();
    const context = await this.workContext(Transaction.id);
    return {
      context,
      Table,
      Transaction,
      RequestHolds,
      Sender,
      query: this.readQueries
        // Joins mix required and optional projections. Keep each result's
        // nullability explicit because Drizzle sees their aliases as strings.
        .selectDistinct({
          transactionId: sql<string>`${Transaction.id}`,
          transactionCreatedAt: sql`${Transaction.createdAt}`.mapWith(
            Transaction.createdAt,
          ),
          subjectTransactionId: sql<string>`${Table.id}`,
          subjectTransactionUpdatedAt: sql`${Table.updatedAt}`.mapWith(
            Table.updatedAt,
          ),
          storeId: sql<string>`${context.storeId}`,
          actorId: sql<string>`${Table.subjectId}`,
          senderId: sql<string | null>`${Sender.subjectId}`,
          recipientId: sql<string | null>`${Recipient.subjectId}`,
          operationKey: sql<string | null>`${Table.operationKey}`,
          advanceRecipientId: sql<string | null>`${AdvanceRecipient.subjectId}`,
          workFunding: sql`${Table.workFunding}`.mapWith(Table.workFunding),
          providerWork: sql`${Table.providerWork}`.mapWith(Table.providerWork),
          executionId: context.executionId,
          providerMode: sql<
            "identity" | "server" | null
          >`${context.providerMode}`,
          connectionId: sql<string | null>`${ProviderConnections.id}`,
          providerExecutorId: sql<
            string | null
          >`${ProviderConnections.subjectId}`,
          resolutionActorId: sql<string | null>`${Reconciler.subjectId}`,
          settlementProviderSubjectId: sql<
            string | null
          >`${SettlementProvider.subjectId}`,
          providerSubjectId: sql<string | null>`${FundingProvider.subjectId}`,
          requestHoldId: sql<
            string | null
          >`${RequestHolds.targetTransactionId}`,
          orderId: sql<string | null>`${FundingOrders.orderId}`,
          assignmentId: sql<
            string | null
          >`${FundingAssignments.storesToBillingModuleWalletsId}`,
          reservationId: context.reservationId,
          providerWalletId: sql<string | null>`${Wallets.providerWalletId}`,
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
          senderWalletId: sql<string>`${Wallets.senderWalletId}`,
          recipientWalletId: sql<string>`${Wallets.recipientWalletId}`,
          advanceRecipientWalletId: sql<
            string | null
          >`${Wallets.advanceRecipientWalletId}`,
        })
        .from(Table)
        .innerJoin(
          Transaction,
          and(
            eq(Table.transactionId, Transaction.id),
            eq(Table.variant, "work"),
          ),
        )
        .innerJoinLateral(context, sql`${context.storeId} is not null`)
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
          Participants,
          and(
            eq(Participants.executionId, context.executionId),
            eq(Participants.variant, "executor"),
            eq(Participants.origin, true),
          ),
        )
        .leftJoin(
          ProviderConnections,
          and(
            eq(ProviderConnections.id, context.providerConnectionId),
            eq(ProviderConnections.subjectId, Participants.subjectId),
            eq(ProviderConnections.identityId, context.providerIdentityId),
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
          and(
            eq(FundingProvider.billingModuleWalletId, Wallets.providerWalletId),
          ),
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
        .leftJoin(
          Sender,
          and(
            eq(Sender.billingModuleWalletId, Wallets.senderWalletId),
            personalParty(
              Wallets.senderWalletId,
              sql`coalesce(${context.reservationId},${Wallets.transactionId})`,
            ),
          ),
        )
        .leftJoin(
          Recipient,
          and(
            eq(Recipient.billingModuleWalletId, Wallets.recipientWalletId),
            personalParty(
              Wallets.recipientWalletId,
              sql`coalesce(${context.reservationId},${Wallets.transactionId})`,
            ),
          ),
        )
        .leftJoin(
          AdvanceRecipient,
          and(
            eq(
              AdvanceRecipient.billingModuleWalletId,
              Wallets.advanceRecipientWalletId,
            ),
          ),
        ),
    };
  }

  private async principals(transactionId: string) {
    const { Sender, Recipient, FundingProvider } = await this.walletContext();
    const walletLinks: TransactionWallets = createTransactionWallets(
      this.appAssembly,
    );
    const Wallets = await walletLinks.participantProjection([transactionId]);

    const { personalParty } = await this.accountPredicates();
    const context = await this.workContext(Wallets.transactionId, true);
    const [row] = await this.readQueries
      .select({
        senderId: Sender.subjectId,
        recipientId: Recipient.subjectId,
        storeId: context.storeId,
        providerSubjectId: FundingProvider.subjectId,
      })
      .from(Wallets)
      .innerJoinLateral(context, sql`${context.storeId} is not null`)
      .leftJoin(
        FundingProvider,
        and(
          eq(FundingProvider.billingModuleWalletId, Wallets.providerWalletId),
        ),
      )
      .leftJoin(
        Sender,
        and(
          eq(Sender.billingModuleWalletId, Wallets.senderWalletId),
          personalParty(
            Wallets.senderWalletId,
            sql`coalesce(${context.reservationId},${Wallets.transactionId})`,
          ),
        ),
      )
      .leftJoin(
        Recipient,
        and(
          eq(Recipient.billingModuleWalletId, Wallets.recipientWalletId),
          personalParty(
            Wallets.recipientWalletId,
            sql`coalesce(${context.reservationId},${Wallets.transactionId})`,
          ),
        ),
      )
      .where(eq(Wallets.transactionId, transactionId));
    return row;
  }

  async workStore(transactionId: string) {
    const context = await this.workContext(sql`${transactionId}::uuid`);
    const [row] = await this.readQueries
      .select({ storeId: context.storeId })
      .from(context);
    return row?.storeId;
  }

  private async receiptByKey(storeId: string, key: string) {
    const { query, Table, context } = await this.workReceipts();
    const [row] = await query
      .where(and(eq(context.storeId, storeId), eq(Table.operationKey, key)))
      .limit(1);
    return row;
  }

  private async receiptByTransactionIds(
    storeId: string | undefined,
    transactionIds: string[],
  ) {
    if (!transactionIds.length) {
      return [];
    }
    const { query, Table, context } = await this.workReceipts();
    return query.where(
      and(
        storeId ? eq(context.storeId, storeId) : undefined,
        inArray(Table.transactionId, transactionIds),
      ),
    );
  }

  private async receiptForTasks(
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
    const { query, context, Transaction, Sender } = await this.workReceipts();
    return query
      .where(
        and(
          eq(context.storeId, storeId),
          inArray(context.taskId, taskIds),
          inArray(Transaction.purpose, filters.purposes),
          filters.senderId ? eq(Sender.subjectId, filters.senderId) : undefined,
          filters.kind ? eq(Transaction.kind, filters.kind) : undefined,
          filters.state ? eq(Transaction.state, filters.state) : undefined,
        ),
      )
      .orderBy(asc(Transaction.id));
  }

  private async receiptHistory(
    storeId: string,
    before: string | undefined,
    taskId: string | undefined,
    limit: number,
  ) {
    const { query, context, Transaction } = await this.workReceipts();
    let earlier: SQL | undefined;
    if (before) {
      const anchorSource = createTransactions(this.appAssembly).readProjection(
        "work_history_cursor",
      );
      await anchorSource.track();
      const anchor = anchorSource.records;
      const anchorContext = await this.workContext(anchor.id);
      const timestamp = this.readQueries
        .selectDistinct({ createdAt: anchor.createdAt, id: anchor.id })
        .from(anchor)
        .innerJoinLateral(anchorContext, sql`true`)
        .where(and(eq(anchorContext.storeId, storeId), eq(anchor.id, before)));
      earlier = sql`(${Transaction.createdAt}, ${Transaction.id}) < (${timestamp})`;
    }
    return query
      .where(
        and(
          eq(context.storeId, storeId),
          taskId ? eq(context.taskId, taskId) : undefined,
          earlier,
        ),
      )
      .orderBy(desc(Transaction.createdAt), desc(Transaction.id))
      .limit(limit);
  }

  private async receiptReservations(storeId: string, taskId: string) {
    const { query, context, Transaction } = await this.workReceipts();
    return query.where(
      and(
        eq(context.storeId, storeId),
        eq(context.taskId, taskId),
        eq(Transaction.kind, "reserve"),
      ),
    );
  }

  private async receiptRequestWork(
    storeId: string,
    taskId: string,
    holdId: string,
  ) {
    const { query, context, Transaction, RequestHolds } =
      await this.workReceipts();
    return query.where(
      and(
        eq(context.storeId, storeId),
        eq(context.taskId, taskId),
        eq(Transaction.kind, "reserve"),
        eq(RequestHolds.targetTransactionId, holdId),
      ),
    );
  }

  private async receiptPendingReconciliations(
    limit: number,
    storeId: string | undefined,
    now: number,
  ) {
    const { query, context, Table, Transaction } = await this.workReceipts();
    return query
      .where(
        and(
          isNotNull(context.executionId),
          storeId ? eq(context.storeId, storeId) : undefined,
          // Social delivery owns the remaining work for a settled direct message.
          sql`(${context.taskId} is not null or ${Table.providerWork} ->> 'state' <> 'settled')`,
          this.reconciliationFilter(now, Table),
        ),
      )
      .orderBy(Table.updatedAt, Transaction.id)
      .limit(limit);
  }
}
