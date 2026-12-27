import "reflect-metadata";
import Decimal from "decimal.js";
import { sql } from "drizzle-orm";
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
import { createService as createTransactions } from "@sps/billing/models/transaction/backend/app/api/src/lib/bootstrap";
import type { ITransactionReceipt } from "@sps/billing/models/transaction/sdk/model";
import type {
  IModel,
  ISubjectTransactionParticipants,
  IWorkReceipt,
} from "@sps/rbac/relations/subjects-to-billing-module-transactions/sdk/model";
import { Repository } from "../../repository";

type ReceiptRow = Awaited<ReturnType<Repository["byTransactionIds"]>>[number];
const Money = Decimal.clone({ precision: 64 });

@injectable()
export class Service extends CRUDService<IModel> {
  declare repository: Repository;
  constructor(@inject(DI.IRepository) repository: Repository) {
    super(repository);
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
      const associations = await this.repository.transactionParticipants(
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
    const parties = await this.repository.principals(record.transactionId);
    if (
      !parties ||
      parties.storeId !== storeId ||
      senderId !== parties.senderId ||
      recipientId !== parties.recipientId ||
      (providerSubjectId ?? null) !== parties.providerSubjectId
    )
      throw new Error(
        "Conflict error. The task Store and posted wallets must match the authorized parties",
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
    const rows = await this.repository.byTransactionIds(storeId, [
      transactionId,
    ]);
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
    const row = await this.repository.byKey(storeId, key);
    if (!row) {
      return undefined;
    }
    const [receipt] = await this.receipts([row]);
    return receipt;
  }
  async history(storeId: string, before?: string, taskId?: string) {
    const rows = await this.repository.history(storeId, before, taskId, 101);
    const items = await this.receipts(rows.slice(0, 100));
    return {
      items,
      nextCursor: rows.length > 100 ? items[items.length - 1].id : null,
    };
  }
  async forWalletHistory(transactionIds: string[]) {
    const rows = await this.repository.byTransactionIds(
      undefined,
      transactionIds,
    );
    return this.receipts(rows);
  }
  async byTransactionIds(storeId: string, transactionIds: string[]) {
    const rows = await this.repository.byTransactionIds(
      storeId,
      transactionIds,
    );
    return this.receipts(rows);
  }
  async forTasks(
    storeId: string,
    taskIds: string[],
    filters?: { senderId?: string; settledOnly?: boolean },
  ) {
    const rows = await this.repository.forTasks(storeId, taskIds, {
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
    const rows = await this.repository.requestWork(storeId, taskId, holdId);
    return this.receipts(rows);
  }

  async budgetCommitted(
    storeId: string,
    taskId: string,
    currencyId: string,
    eventId?: string,
    stageId?: string,
  ) {
    const rows = await this.repository.reservations(storeId, taskId);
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
  protected reconciliationFilter(now: number) {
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
    const rows = await this.repository.pendingReconciliations(
      limit,
      storeId,
      this.reconciliationFilter(Date.now()),
    );
    return this.receipts(rows);
  }
}
