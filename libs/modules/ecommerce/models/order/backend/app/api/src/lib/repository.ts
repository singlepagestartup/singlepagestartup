import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  DatabaseRepository,
  trackRepositoryRead,
  consistencyContext,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import type { IWalletPurchaseQuote } from "@sps/ecommerce/models/order/sdk/model";
import { Table } from "@sps/ecommerce/models/order/backend/repository/database";
import { Table as Checkout } from "@sps/ecommerce/relations/orders-to-orders/backend/repository/database";
import { Table as Confirmation } from "@sps/ecommerce/relations/order-quotes-to-billing-module-transactions/backend/repository/database";
import type { IBankQuote } from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import { and, asc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import type {
  IOrderWork,
  IOrderWorkFile,
  IOrderWorkPayment,
  IOrderWorkDecision,
  TWorkFulfillmentState,
} from "@sps/ecommerce/models/order/sdk/model/src/lib/work";

// Older orders and already-issued payment intents refer to a generated result ID.
function storedWork(record: IOrderWork): IOrderWork {
  const legacy = record as IOrderWork & {
    versions?: (IOrderWorkFile & { number?: number })[];
    acceptedVersionId?: string | null;
  };
  if (!legacy.versions) {
    return record;
  }
  const files =
    record.files ??
    legacy.versions.map(({ id, number, ...file }) => ({
      ...file,
      id: file.previewFileId,
      ...(id !== file.previewFileId && { legacyMessageId: id }),
    }));
  const fileIds = new Map(
    files.flatMap((file) =>
      file.legacyMessageId ? [[file.legacyMessageId, file.id] as const] : [],
    ),
  );
  const actualId = (id: string) => fileIds.get(id) ?? id;
  const decisions = record.decisions.map((entry) => {
    const { resultVersionId, ...decision } = entry as IOrderWorkDecision & {
      resultVersionId?: string;
    };
    return {
      ...decision,
      fileId: actualId(decision.fileId ?? resultVersionId!),
    };
  });
  const { versions, acceptedVersionId, ...rest } = legacy;
  const payment = record.paid as
    (IOrderWorkPayment & { resultVersionId?: string | null }) | null;
  let paid: IOrderWorkPayment | null = null;
  if (payment) {
    const { resultVersionId, ...entry } = payment;
    const fileId = entry.fileId ?? resultVersionId;
    paid = { ...entry, fileId: fileId ? actualId(fileId) : null };
  }
  const accepted = Object.hasOwn(rest, "acceptedFileId")
    ? rest.acceptedFileId
    : acceptedVersionId;
  return {
    ...rest,
    files,
    decisions,
    paid,
    acceptedFileId: accepted ? actualId(accepted) : null,
  };
}

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  protected override get writeScope() {
    return and(isNull(Table.bankQuote), isNull(Table.walletCheckout));
  }

  override async updateFirstByField(
    field: string,
    value: unknown,
    data: Record<string, unknown>,
  ) {
    const order = await this.consumeFirstByField(field, value, data);
    if (!order) {
      throw new Error("Conflict error. No editable Order matches this request");
    }
    return order;
  }

  override async deleteFirstByField(field: string, value: unknown) {
    const deleted = await super.deleteFirstByField(field, value);
    if (!deleted && (await this.findByField(field, value)).length) {
      throw new Error("Conflict error. No editable Order matches this request");
    }
    return deleted;
  }

  async promoteBankExchange(id: string) {
    const [order] = await this.db
      .update(Table)
      .set({ status: "paid", type: "history", variant: "currency-exchange" })
      .where(
        and(
          eq(Table.id, id),
          eq(Table.type, "quote"),
          sql`not exists (select 1 from ${Confirmation} where ${Confirmation.quoteId} = ${Table.id})`,
          sql`${Table.bankQuote}->>'operationType' = 'exchange'`,
        ),
      )
      .returning({ id: Table.id });
    if (!order) {
      throw new Error(
        "Conflict error. No pending exchange quote matches this order",
      );
    }
  }

  private checkPublicQuery(
    props?: Parameters<DatabaseRepository<typeof Table>["find"]>[0],
  ) {
    for (const clauses of [
      props?.params?.filters?.and,
      props?.params?.orderBy?.and,
    ]) {
      if (!Array.isArray(clauses)) {
        continue;
      }
      for (const clause of clauses) {
        if (
          typeof clause?.column === "string" &&
          !Object.hasOwn(this.selectSchema.shape, clause.column.split("->>")[0])
        ) {
          throw new Error("Validation error. Unknown public Order column");
        }
      }
    }
  }

  override async find(
    props?: Parameters<DatabaseRepository<typeof Table>["find"]>[0],
  ) {
    this.checkPublicQuery(props);
    return super.find(props);
  }

  override async count(
    props?: Parameters<DatabaseRepository<typeof Table>["count"]>[0],
  ) {
    this.checkPublicQuery(props);
    return super.count(props);
  }

  async insertWalletCheckout(quote: IWalletPurchaseQuote) {
    const { id, orderId, ...terms } = quote;
    await this.db.insert(Table).values({
      id,
      type: "quote",
      variant: "wallet-checkout",
      walletCheckout: terms,
    });
    await this.db.insert(Checkout).values({ quoteId: id, orderId });
  }

  async walletCheckout(id: string, orderId: string, payerWalletId: string) {
    await this.trackRead({ and: [{ column: "id", method: "eq", value: id }] });
    await trackRepositoryRead(Checkout, this.db);
    await trackRepositoryRead(Confirmation, this.db);
    const [row] = await this.db
      .select({
        terms: Table.walletCheckout,
        receiptId: Confirmation.transactionId,
      })
      .from(Table)
      .innerJoin(Checkout, eq(Checkout.quoteId, Table.id))
      .leftJoin(Confirmation, eq(Confirmation.quoteId, Table.id))
      .where(and(eq(Table.id, id), eq(Checkout.orderId, orderId)));
    if (row?.terms?.payerWalletId !== payerWalletId) return undefined;
    return { terms: { ...row.terms, id, orderId }, receiptId: row.receiptId };
  }

  async paidWalletCheckouts(
    filter: { receiptIds: string[] } | { orderIds: string[] },
  ) {
    const byReceipt = "receiptIds" in filter;
    const ids = byReceipt ? filter.receiptIds : filter.orderIds;
    if (!ids.length) return [];
    await this.trackRead();
    await trackRepositoryRead(Checkout, this.db);
    await trackRepositoryRead(Confirmation, this.db);
    const rows = await this.db
      .select({
        id: Table.id,
        orderId: Checkout.orderId,
        terms: Table.walletCheckout,
        receiptId: Confirmation.transactionId,
      })
      .from(Table)
      .innerJoin(Checkout, eq(Checkout.quoteId, Table.id))
      .innerJoin(Confirmation, eq(Confirmation.quoteId, Table.id))
      .where(
        and(
          eq(Table.variant, "wallet-checkout"),
          inArray(
            byReceipt ? Confirmation.transactionId : Checkout.orderId,
            ids,
          ),
        ),
      );
    return rows.flatMap(({ id, orderId, terms, receiptId }) =>
      orderId && terms && receiptId
        ? [{ receiptId, terms: { ...terms, id, orderId } }]
        : [],
    );
  }

  async acceptWalletCheckout(id: string, receiptId: string) {
    await this.db
      .insert(Confirmation)
      .values({ quoteId: id, transactionId: receiptId });
  }

  async insertBankQuote(quote: IBankQuote) {
    const { id, ...bankQuote } = quote;
    await this.db
      .insert(Table)
      .values({ id, bankQuote, type: "quote", variant: "bank-quote" });
  }

  async lockBankQuote(id: string, senderWalletId: string) {
    const [row] = await this.db
      .select({ terms: Table.bankQuote })
      .from(Table)
      .where(
        and(
          eq(Table.id, id),
          sql`${Table.bankQuote}->>'senderWalletId' = ${senderWalletId}`,
        ),
      )
      .for("update");
    if (row?.terms) {
      const [confirmation] = await this.db
        .select({ receiptId: Confirmation.transactionId })
        .from(Confirmation)
        .where(eq(Confirmation.quoteId, id));
      return {
        terms: { ...row.terms, id },
        receiptId: confirmation?.receiptId ?? null,
      };
    }
    return undefined;
  }

  async acceptBankQuote(id: string, receiptId: string, duplicate = false) {
    await this.db
      .insert(Confirmation)
      .values({ quoteId: id, transactionId: receiptId });
    await this.db
      .update(Table)
      .set({
        status: duplicate ? "duplicate" : "paid",
      })
      .where(and(eq(Table.id, id), isNotNull(Table.bankQuote)));
  }

  async acceptedBankQuotes(receiptIds: string[]) {
    if (!receiptIds.length) {
      return [];
    }
    await this.trackRead();
    await trackRepositoryRead(Confirmation, this.db);
    const rows = await this.db
      .select({
        id: Table.id,
        receiptId: Confirmation.transactionId,
        terms: Table.bankQuote,
        type: Table.type,
      })
      .from(Table)
      .innerJoin(Confirmation, eq(Confirmation.quoteId, Table.id))
      .where(
        and(
          inArray(Confirmation.transactionId, receiptIds),
          sql`${Table.status} <> 'duplicate'`,
          isNotNull(Table.bankQuote),
        ),
      );
    return rows.flatMap((row) =>
      row.receiptId && row.terms
        ? [
            {
              receiptId: row.receiptId,
              orderId: row.type === "history" ? row.id : null,
              terms: { ...row.terms, id: row.id },
            },
          ]
        : [],
    );
  }

  async fulfillmentForOrder(orderId: string) {
    await this.trackRead({
      and: [{ column: "id", method: "eq", value: orderId }],
    });
    const [row] = await this.db
      .select({ work: Table.fulfillmentWork })
      .from(Table)
      .where(eq(Table.id, orderId));
    return row?.work ? storedWork(row.work) : undefined;
  }

  async fulfillmentStatesForCustomer(customerId: string, orderIds: string[]) {
    if (!orderIds.length) {
      return [];
    }
    await this.trackRead({
      and: [{ column: "id", method: "inArray", value: orderIds }],
    });
    const work = Table.fulfillmentWork;
    return this.db
      .select({
        orderId: Table.id,
        state: sql<TWorkFulfillmentState>`${work}->>'state'`,
      })
      .from(Table)
      .where(
        and(
          inArray(Table.id, orderIds),
          eq(Table.type, "history"),
          sql`${work}->>'orderId' = ${Table.id}::text`,
          sql`${work}->>'customerId' = ${customerId}`,
          sql`${work}->>'state' is not null`,
        ),
      );
  }

  async saveFulfillment(orderId: string, work: IOrderWork) {
    const [row] = await this.db
      .update(Table)
      .set({ fulfillmentWork: work })
      .where(eq(Table.id, orderId))
      .returning({ work: Table.fulfillmentWork });
    if (!row?.work) {
      throw new Error("Not Found error. Order does not exist");
    }
    return storedWork(row.work);
  }

  async patchFulfillment(orderId: string, changes: Partial<IOrderWork>) {
    // Merge only the updated fields so an outbox acknowledgement cannot overwrite delivery.
    const patch = JSON.stringify({
      ...changes,
      updatedAt: new Date().toISOString(),
    });
    const [row] = await this.db
      .update(Table)
      .set({
        fulfillmentWork: sql`${Table.fulfillmentWork} || ${patch}::jsonb`,
      })
      .where(and(eq(Table.id, orderId), isNotNull(Table.fulfillmentWork)))
      .returning({ work: Table.fulfillmentWork });
    if (!row?.work) {
      throw new Error("Not Found error. Order work does not exist");
    }
    return storedWork(row.work);
  }

  async missingPayments(limit: number) {
    await this.trackRead();
    return this.db
      .select({ orderId: Table.id })
      .from(Table)
      .where(
        and(
          eq(Table.status, "paid"),
          isNotNull(Table.fulfillmentWork),
          sql`${Table.fulfillmentWork}->>'paid' is null`,
        ),
      )
      .orderBy(asc(Table.updatedAt), asc(Table.id))
      .limit(limit);
  }

  async undeliveredPayments(limit: number) {
    await this.trackRead();
    const work = Table.fulfillmentWork;
    const rows = await this.db
      .select({ work })
      .from(Table)
      .where(
        sql`${work}->>'paid' is not null and (${work}->>'paidDispatchedAt' is null or
        (${work}->>'receiptFileId' is null and (${work}->>'paidDispatchedAt')::timestamptz < now() - interval '5 minutes'))`,
      )
      .orderBy(asc(Table.updatedAt), asc(Table.id))
      .limit(limit);
    return rows.flatMap(({ work }) => (work ? [storedWork(work)] : []));
  }

  withLifecycleLock<T>(
    id: string,
    operation: () => Promise<T>,
    mode: "update" | "no key update" = "update",
  ): Promise<T> {
    const run = async () => {
      await this.lockForLifecycle({ id, mode });
      return operation();
    };
    if (consistencyContext.getStore()?.database) {
      return run();
    }
    return withConsistencyTransaction(this.db, run);
  }

  async lockForLifecycle(props: {
    id: string;
    mode?: "update" | "no key update";
  }) {
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "id", method: "eq", value: props.id }],
    });
    return this.db
      .select({ id: Table.id })
      .from(Table)
      .where(eq(Table.id, props.id))
      .for(props.mode ?? "update");
  }
}
