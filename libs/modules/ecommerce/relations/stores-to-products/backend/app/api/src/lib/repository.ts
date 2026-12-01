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
import {
  and,
  eq,
  exists,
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
  private publishedOfferIdentity() {
    return and(
      eq(Table.id, BankVersion.offerId),
      eq(Table.storeId, BankVersion.storeId),
      eq(Table.sku, BankVersion.sku),
    );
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
      .innerJoin(Table, this.publishedOfferIdentity())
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
  async lockOffer(id: string) {
    const [offer] = await this.db
      .select()
      .from(Table)
      .where(eq(Table.id, id))
      .for("update");
    return offer;
  }
  async closeBankVersions(offerId: string, endsAt: Date) {
    await this.db
      .update(BankVersion)
      .set({ endsAt })
      .where(and(eq(BankVersion.offerId, offerId), isNull(BankVersion.endsAt)));
  }
  async insertBankVersion(data: typeof BankVersion.$inferInsert) {
    const [version] = await this.db
      .insert(BankVersion)
      .values(data)
      .returning();
    return version;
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
                exists(
                  this.db
                    .select({ id: Table.id })
                    .from(Table)
                    .where(this.publishedOfferIdentity()),
                ),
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
  async insertBankQuote(data: typeof BankQuote.$inferInsert) {
    await this.db.insert(BankQuote).values(data);
  }
  async bankQuote(id: string, actorId: string, lock = false) {
    const query = this.db
      .select()
      .from(BankQuote)
      .where(and(eq(BankQuote.id, id), eq(BankQuote.actorId, actorId)));
    const [quote] = lock ? await query.for("update") : await query;
    return quote;
  }
  async acceptBankQuote(id: string, receiptId: string) {
    await this.db
      .update(BankQuote)
      .set({ receiptId })
      .where(eq(BankQuote.id, id));
  }
}
