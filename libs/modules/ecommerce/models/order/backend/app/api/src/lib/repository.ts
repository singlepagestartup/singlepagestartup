import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  activeRecord,
  DatabaseRepository,
  type IReadProjection,
  trackRepositoryRead,
  consistencyContext,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { Table } from "@sps/ecommerce/models/order/backend/repository/database";
import type { IBankQuote } from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import { and, asc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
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
  workOriginProjection(alias: string) {
    return this.scopedProjection(alias, undefined, false, this.readScope, {
      id: Table.id,
      fulfillmentWork: Table.fulfillmentWork,
    }) as unknown as IReadProjection<
      Pick<typeof Table.$inferSelect, "id" | "fulfillmentWork">
    >;
  }

  async isEditable(id: string) {
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "id", method: "eq", value: id }],
    });
    const [eligible] = await this.db
      .select({ id: Table.id })
      .from(Table)
      .where(and(eq(Table.id, id), activeRecord(Table), this.writeScope))
      .limit(1);
    return Boolean(eligible);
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

  async promoteBankExchange(id: string, unconfirmed: ReturnType<typeof sql>) {
    const [order] = await this.db
      .update(Table)
      .set({ status: "paid", type: "history", variant: "currency-exchange" })
      .where(
        and(
          activeRecord(Table),
          eq(Table.id, id),
          eq(Table.type, "quote"),
          unconfirmed,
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
    await this.trackRead({ and: [{ column: "id", method: "eq", value: id }] });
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
    return row?.terms ? { ...row.terms, id } : undefined;
  }

  async markBankQuoteAccepted(id: string, duplicate: boolean) {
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
