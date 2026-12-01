import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  DatabaseRepository,
  withConsistencyTransaction,
  consistencyContext,
} from "@sps/shared-backend-api";
import {
  Table,
  BankVersion,
  BankQuote,
} from "@sps/ecommerce/relations/stores-to-products/backend/repository/database";
import type { IBankQuote } from "@sps/ecommerce/relations/stores-to-products/sdk/model/src/lib/bank";
import {
  and,
  eq,
  gt,
  inArray,
  lte,
  isNull,
  isNotNull,
  lt,
  or,
  desc,
} from "drizzle-orm";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  atomic<T>(run: () => Promise<T>): Promise<T> {
    if (consistencyContext.getStore()?.database) {
      return run();
    }
    return withConsistencyTransaction(this.db, run);
  }
  async bankOfferIds(offerIds: string[]) {
    if (!offerIds.length) {
      return [];
    }
    await this.trackRead({
      and: [{ column: "id", method: "inArray", value: offerIds }],
    });
    const rows = await this.db
      .selectDistinct({ id: BankVersion.offerId })
      .from(BankVersion)
      .where(inArray(BankVersion.offerId, offerIds));
    return rows.map((row) => row.id);
  }
  async servicingStoreIds(storeId?: string) {
    await this.trackRead(
      storeId
        ? { and: [{ column: "storeId", method: "eq", value: storeId }] }
        : undefined,
    );
    const now = new Date();
    const rows = await this.db
      .selectDistinct({ id: BankVersion.storeId })
      .from(BankVersion)
      .innerJoin(
        Table,
        and(
          eq(Table.id, BankVersion.offerId),
          eq(Table.storeId, BankVersion.storeId),
          eq(Table.sku, BankVersion.sku),
        ),
      )
      .where(
        and(
          storeId ? eq(BankVersion.storeId, storeId) : undefined,
          lte(BankVersion.startsAt, now),
          isNull(BankVersion.endsAt),
          or(isNull(BankVersion.validUntil), gt(BankVersion.validUntil, now)),
          or(
            isNull(BankVersion.pairId),
            isNotNull(BankVersion.bid),
            isNotNull(BankVersion.ask),
          ),
        ),
      )
      .orderBy(BankVersion.storeId);
    return rows.map(({ id }) => id);
  }
  async publishBankVersion(data: typeof BankVersion.$inferInsert) {
    return this.atomic(async () => {
      const [offer] = await this.db
        .select()
        .from(Table)
        .where(and(eq(Table.id, data.offerId), eq(Table.storeId, data.storeId)))
        .for("update");
      if (!offer || offer.sku !== data.sku) {
        throw new Error("Conflict error. Offer changed during publication");
      }
      const now = new Date();
      await this.db
        .update(BankVersion)
        .set({ endsAt: now })
        .where(
          and(
            eq(BankVersion.offerId, data.offerId),
            isNull(BankVersion.endsAt),
          ),
        );
      const [version] = await this.db
        .insert(BankVersion)
        .values({ ...data, startsAt: now })
        .returning();
      await this.db
        .update(Table)
        .set({ updatedAt: now })
        .where(eq(Table.id, offer.id));
      return version;
    });
  }
  async bankVersions(filter: {
    storeId: string;
    offerId?: string;
    active?: boolean;
    at?: Date;
    from?: Date;
    to?: Date;
    limit?: number;
  }) {
    await this.trackRead({
      and: [{ column: "storeId", method: "eq", value: filter.storeId }],
    });
    return this.db
      .select()
      .from(BankVersion)
      .where(
        and(
          eq(BankVersion.storeId, filter.storeId),
          filter.offerId ? eq(BankVersion.offerId, filter.offerId) : undefined,
          filter.active
            ? and(
                isNull(BankVersion.endsAt),
                or(
                  isNull(BankVersion.validUntil),
                  gt(BankVersion.validUntil, new Date()),
                ),
              )
            : undefined,
          filter.at
            ? and(
                lte(BankVersion.startsAt, filter.at),
                or(
                  isNull(BankVersion.validUntil),
                  gt(BankVersion.validUntil, filter.at),
                ),
                or(
                  isNull(BankVersion.endsAt),
                  gt(BankVersion.endsAt, filter.at),
                ),
              )
            : undefined,
          filter.to ? lt(BankVersion.startsAt, filter.to) : undefined,
          filter.from
            ? and(
                or(
                  isNull(BankVersion.validUntil),
                  gt(BankVersion.validUntil, filter.from),
                ),
                or(
                  isNull(BankVersion.endsAt),
                  gt(BankVersion.endsAt, filter.from),
                ),
              )
            : undefined,
        ),
      )
      .orderBy(desc(BankVersion.startsAt), desc(BankVersion.id))
      .limit(filter.limit ?? 1000);
  }
  async saveBankQuote(terms: IBankQuote) {
    await this.db.insert(BankQuote).values({
      id: terms.id,
      actorId: terms.actorId,
      versionId: terms.versionId,
      terms,
    });
    return terms;
  }
  async bankQuote(id: string, actorId: string, lock = false) {
    const query = this.db
      .select()
      .from(BankQuote)
      .where(and(eq(BankQuote.id, id), eq(BankQuote.actorId, actorId)));
    const [quote] = lock ? await query.for("update") : await query;
    return quote;
  }
  async acceptBankQuote(
    id: string,
    receiptId: string,
    operationKey: string,
    orderId?: string,
  ) {
    await this.db
      .update(BankQuote)
      .set({ receiptId, operationKey, orderId })
      .where(eq(BankQuote.id, id));
  }
}
