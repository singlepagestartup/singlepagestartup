import "reflect-metadata";
import { Table as OrderPayment } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/backend/repository/database";
import { injectFromBase, injectable } from "inversify";
import {
  activeRecord,
  DatabaseRepository,
  trackRepositoryRead,
  consistencyContext,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { Table } from "@sps/ecommerce/models/order/backend/repository/database";
import { Table as Invoice } from "@sps/billing/models/invoice/backend/repository/database";
import {
  Table as OrderTransaction,
  bankQuoteConfirmationVariant,
} from "@sps/ecommerce/relations/orders-to-billing-module-transactions/backend/repository/database";
import type { IBankQuote } from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import {
  and,
  asc,
  eq,
  exists,
  inArray,
  isNotNull,
  isNull,
  or,
  sql,
} from "drizzle-orm";
import type {
  IOrderWork,
  TWorkFulfillmentState,
} from "@sps/ecommerce/models/order/sdk/model/src/lib/work";

function storedWork(row: IOrderWork): IOrderWork {
  const { workPricing, paymentMode, workTariff, workPurchaseQuote, ...work } =
    row as IOrderWork & { workTariff?: unknown; workPurchaseQuote?: unknown };
  return { ...work, files: work.files ?? [] };
}

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  protected override async beforeLifecycleChange(
    _action: "delete" | "restore" | "destroy",
    record: typeof Table.$inferSelect,
  ) {
    if (record.bankQuote) {
      throw new Error("Conflict error. No editable Order matches this request");
    }
    if (await this.deletionBlocked?.(record.id)) {
      throw new Error("Conflict error. Order has a recorded purchase attempt");
    }
    if (await this.hasFinancialHistory(record.id)) {
      throw new Error("Conflict error. Order belongs to the payment history");
    }
  }

  deletionBlocked?: (orderId: string) => Promise<boolean>;

  // A canceled order cannot be purged while any archived payment can refer to it.
  async hasFinancialHistory(id: string, includeUnpaid = false) {
    if (includeUnpaid) {
      await trackRepositoryRead(Table, this.db, {
        and: [{ column: "id", method: "eq", value: id }],
      });
      const [eligible] = await this.db
        .select({ id: Table.id })
        .from(Table)
        .where(and(eq(Table.id, id), activeRecord(Table), this.writeScope))
        .limit(1);
      if (!eligible) {
        return true;
      }
    }
    await trackRepositoryRead(
      OrderTransaction,
      this.db,
      { and: [{ column: "orderId", method: "eq", value: id }] },
      { endpoints: false },
    );
    const [receipt] = await this.db
      .select({ id: OrderTransaction.id })
      .from(OrderTransaction)
      .where(eq(OrderTransaction.orderId, id))
      .limit(1);
    if (receipt) {
      return true;
    }
    await trackRepositoryRead(
      OrderPayment,
      this.db,
      { and: [{ column: "orderId", method: "eq", value: id }] },
      { endpoints: false },
    );
    const [payment] = await this.db
      .select({ id: OrderPayment.id })
      .from(OrderPayment)
      .where(
        and(
          eq(OrderPayment.orderId, id),
          includeUnpaid
            ? undefined
            : or(
                isNotNull(OrderPayment.walletPurchaseTerms),
                isNotNull(OrderPayment.depositCreditedAt),
              ),
        ),
      )
      .limit(1);
    return Boolean(payment);
  }

  protected override get writeScope() {
    return isNull(Table.bankQuote);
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
          activeRecord(Table),
          eq(Table.id, id),
          eq(Table.type, "quote"),
          // A past confirmation prevents a second exchange even after archival.
          sql`not exists (select 1 from ${OrderTransaction} where ${OrderTransaction.orderId} = ${Table.id} and ${OrderTransaction.variant} = ${bankQuoteConfirmationVariant})`,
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
          activeRecord(Table),
          eq(Table.id, id),
          sql`${Table.bankQuote}->>'senderWalletId' = ${senderWalletId}`,
        ),
      )
      .for("update");
    if (row?.terms) {
      const [confirmation] = await this.db
        .select({
          receiptId: OrderTransaction.transactionId,
          active: activeRecord(OrderTransaction),
        })
        .from(OrderTransaction)
        .where(
          and(
            eq(OrderTransaction.orderId, id),
            eq(OrderTransaction.variant, bankQuoteConfirmationVariant),
          ),
        );
      if (confirmation && !confirmation.active) {
        throw new Error("Conflict error. The bank quote was already confirmed");
      }
      return {
        terms: { ...row.terms, id },
        receiptId: confirmation?.receiptId ?? null,
      };
    }
    return undefined;
  }

  async acceptBankQuote(id: string, receiptId: string, duplicate = false) {
    await this.db.insert(OrderTransaction).values({
      orderId: id,
      transactionId: receiptId,
      variant: bankQuoteConfirmationVariant,
    });
    await this.db
      .update(Table)
      .set({
        status: duplicate ? "duplicate" : "paid",
      })
      .where(
        and(activeRecord(Table), eq(Table.id, id), isNotNull(Table.bankQuote)),
      );
  }

  async fulfillmentForOrder(orderId: string) {
    await this.trackRead({
      and: [{ column: "id", method: "eq", value: orderId }],
    });
    const [row] = await this.db
      .select({ work: Table.fulfillmentWork })
      .from(Table)
      .where(and(activeRecord(Table), eq(Table.id, orderId)));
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
          activeRecord(Table),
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
      .where(and(activeRecord(Table), eq(Table.id, orderId)))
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
      .where(
        and(
          activeRecord(Table),
          eq(Table.id, orderId),
          isNotNull(Table.fulfillmentWork),
        ),
      )
      .returning({ work: Table.fulfillmentWork });
    if (!row?.work) {
      throw new Error("Not Found error. Order work does not exist");
    }
    return storedWork(row.work);
  }

  async missingPayments(limit: number) {
    await this.trackRead();
    await trackRepositoryRead(Invoice, this.db, {
      and: [{ column: "status", method: "eq", value: "paid" }],
    });
    const paidServiceInvoice = this.db
      .select({ id: Invoice.id })
      .from(Invoice)
      .where(
        and(
          activeRecord(Invoice),
          eq(
            Invoice.id,
            sql`(${Table.fulfillmentWork}->'resultInvoice'->>'id')::uuid`,
          ),
          eq(Invoice.variant, "service-result"),
          eq(Invoice.status, "paid"),
        ),
      );
    return this.db
      .select({ orderId: Table.id })
      .from(Table)
      .where(
        and(
          activeRecord(Table),
          or(
            eq(Table.status, "paid"),
            and(
              eq(Table.status, "canceled"),
              sql`${Table.fulfillmentWork}->>'state' = 'canceled'`,
              exists(paidServiceInvoice),
            ),
          ),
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
        and(
          activeRecord(Table),
          sql`${work}->>'paid' is not null and (${work}->>'paidDispatchedAt' is null or
        (${work}->>'receiptFileId' is null and (${work}->>'paidDispatchedAt')::timestamptz < now() - interval '5 minutes'))`,
        ),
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
      .where(and(activeRecord(Table), eq(Table.id, props.id)))
      .for(props.mode ?? "update");
  }
}
