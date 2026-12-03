import "reflect-metadata";
import { createService as createProviderConnections } from "@sps/rbac/relations/subjects-to-identities-to-billing-module-transactions/backend/app/api/src/lib/bootstrap";
import Decimal from "decimal.js";
import { sql } from "drizzle-orm";
import { v5 as uuidFromKey } from "uuid";
import { inject, injectable } from "inversify";
import { CRUDService, DI } from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/relations/subjects-to-billing-module-transactions/backend/repository/database";
import { walletPostingReceipt } from "@sps/billing/models/transaction/backend/app/api/src/lib/repository";
import type { IWorkReceipt } from "@sps/rbac/relations/subjects-to-billing-module-transactions/sdk/model";
import { Repository } from "../../repository";

type ReceiptRow = Awaited<ReturnType<Repository["byTransactionIds"]>>[number];
const Money = Decimal.clone({ precision: 64 });

@injectable()
export class Service extends CRUDService<typeof Table.$inferSelect> {
  declare repository: Repository;
  constructor(@inject(DI.IRepository) repository: Repository) {
    super(repository);
  }

  override async find(
    props?: Parameters<CRUDService<typeof Table.$inferSelect>["find"]>[0],
  ) {
    const records = await super.find(props);
    const associations = await this.repository.adminAssociations(
      records.map((row) => row.transactionId),
    );
    const rows = new Map(associations.map((row) => [row.transactionId, row]));
    return records.map((record) => {
      const row = rows.get(record.transactionId);
      return {
        ...record,
        storeId: row?.storeId ?? null,
        senderId: row?.senderId ?? null,
        recipientId: row?.recipientId ?? null,
        advanceRecipientId: row?.advanceRecipientId ?? null,
      };
    });
  }
  async record({
    storeId,
    data,
  }: {
    storeId: string;
    data: typeof Table.$inferInsert & {
      operationKey: string;
      senderId: string;
      recipientId: string;
      providerSubjectId?: string;
    };
  }) {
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

  protected receipt(
    row: ReceiptRow,
  ): IWorkReceipt & { subjectTransactionId: string } {
    const {
      workFunding,
      providerWork,
      resolutionActorId,
      providerExecutorId,
      connectionId,
      settlementProviderSubjectId,
      providerSubjectId,
      orderId,
      assignmentId,
      requestHoldId,
      operationKey,
      postingOperationKey,
      subjectTransactionUpdatedAt,
      ...fields
    } = row;
    if (!operationKey)
      throw new Error(
        "Data integrity error. Work receipt has no operation key",
      );
    let funding: IWorkReceipt["workFunding"] = null;
    if (workFunding) {
      if (
        row.fundingPrecision === null ||
        (row.providerWalletId && !providerSubjectId)
      )
        throw new Error(
          "Data integrity error. Accepted work funding is incomplete",
        );
      funding = {
        payer: workFunding.payer,
        ...(workFunding.actualCost && { actualCost: true }),
        ...(workFunding.requestMarkupPercent !== undefined && {
          requestMarkupPercent: workFunding.requestMarkupPercent,
        }),
        ...(requestHoldId && { requestHoldId }),
        ...(orderId && { orderId }),
        ...(assignmentId && { assignmentId }),
        payerWalletId: row.senderWalletId,
        recipientWalletId: row.recipientWalletId,
        precision: row.fundingPrecision,
        ...(providerSubjectId &&
          row.providerWalletId && {
            provider: {
              subjectId: providerSubjectId,
              walletId: row.providerWalletId,
            },
          }),
      };
    }
    if (providerWork?.resolution && !resolutionActorId) {
      throw new Error("Data integrity error. Work resolution has no author");
    }
    const resolution = providerWork?.resolution;
    return {
      ...fields,
      walletPosting: walletPostingReceipt(
        { ...fields, operationKey: postingOperationKey },
        fields,
      ),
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
      settlement: row.settlement && {
        ...row.settlement,
        ...(settlementProviderSubjectId && {
          providerSubjectId: settlementProviderSubjectId,
        }),
      },
    };
  }
  async updateProviderWork(
    receipt: IWorkReceipt & { subjectTransactionId: string },
    providerWork: NonNullable<IWorkReceipt["providerWork"]>,
  ) {
    const { executorId, connectionId, resolution, ...details } = providerWork;
    if (connectionId)
      await createProviderConnections(this.appAssembly).bind(
        receipt.id,
        receipt.storeId,
        connectionId,
        executorId,
      );
    if (executorId && !connectionId)
      throw new Error(
        "Validation error. A provider executor requires its connection",
      );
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
    await this.update({
      id: receipt.subjectTransactionId,
      data: {
        providerWork: { ...details, resolution: storedResolution },
        updatedAt: new Date(),
      },
    });
  }
  async byKey(storeId: string, key: string) {
    const row = await this.repository.byKey(storeId, key);
    return row && this.receipt(row);
  }
  async history(storeId: string, before?: string, taskId?: string) {
    const rows = await this.repository.history(storeId, before, taskId, 101);
    return {
      items: rows.slice(0, 100).map((row) => this.receipt(row)),
      nextCursor: rows.length > 100 ? rows[99].id : null,
    };
  }
  async forWalletHistory(transactionIds: string[]) {
    return (
      await this.repository.byTransactionIds(undefined, transactionIds)
    ).map((row) => this.receipt(row));
  }
  async byTransactionIds(storeId: string, transactionIds: string[]) {
    return (
      await this.repository.byTransactionIds(storeId, transactionIds)
    ).map((row) => this.receipt(row));
  }
  async forTasks(
    storeId: string,
    taskIds: string[],
    filters?: { senderId?: string; settledOnly?: boolean },
  ) {
    return (
      await this.repository.forTasks(storeId, taskIds, {
        senderId: filters?.senderId,
        purposes: [
          "agent-work",
          "agent-work-payout",
          "customer-work-hold",
          "customer-work-payment",
        ],
        ...(filters?.settledOnly && { kind: "reserve", state: "settled" }),
      })
    ).map((row) => this.receipt(row));
  }
  async requestWork(storeId: string, taskId: string, holdId: string) {
    return (await this.repository.requestWork(storeId, taskId, holdId)).map(
      (row) => this.receipt(row),
    );
  }

  async budgetCommitted(
    storeId: string,
    taskId: string,
    currencyId: string,
    eventId?: string,
    stageId?: string,
  ) {
    const rows = await this.repository.reservations(
      storeId,
      taskId,
      currencyId,
    );
    let committed = new Money(0),
      stageCommitted = new Money(0),
      runCommitted = new Money(0);
    for (const row of rows) {
      const amount =
        row.state === "held"
          ? row.amount
          : row.state === "settled"
            ? row.settlement?.workAmount
            : undefined;
      if (!amount || row.purpose === "customer-work-hold") continue;
      committed = committed.plus(amount);
      if (row.stageId === null || row.stageId === stageId)
        stageCommitted = stageCommitted.plus(amount);
      if (eventId && eventId === row.eventId)
        runCommitted = runCommitted.plus(amount);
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
    return (
      await this.repository.pendingReconciliations(
        limit,
        storeId,
        this.reconciliationFilter(Date.now()),
      )
    ).map((row) => this.receipt(row));
  }
}
