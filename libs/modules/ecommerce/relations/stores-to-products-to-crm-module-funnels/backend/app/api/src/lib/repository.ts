import "reflect-metadata";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { injectFromBase, injectable } from "inversify";
import {
  activeRecord,
  DatabaseRepository,
  trackRepositoryRead,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { Table } from "@sps/ecommerce/relations/stores-to-products-to-crm-module-funnels/backend/repository/database";
import { Table as Offer } from "@sps/ecommerce/relations/stores-to-products/backend/repository/database";

export interface IProductScope {
  storeId: string;
  productId: string;
}

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  protected override async beforeLifecycleChange() {
    throw new Error(
      "Forbidden error. Product funnel assignments are managed by the store",
    );
  }

  async offers(scope: IProductScope) {
    await trackRepositoryRead(Offer, this.db, {
      and: [
        { column: "storeId", method: "eq", value: scope.storeId },
        { column: "productId", method: "eq", value: scope.productId },
      ],
    });
    return this.db
      .select({ id: Offer.id, settings: Offer.settings })
      .from(Offer)
      .where(
        and(
          activeRecord(Offer),
          eq(Offer.storeId, scope.storeId),
          eq(Offer.productId, scope.productId),
        ),
      )
      .orderBy(asc(Offer.id));
  }

  async links(offerIds: string[]) {
    if (!offerIds.length) return [];
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "offerId", method: "inArray", value: offerIds }],
    });
    return this.db
      .select()
      .from(Table)
      .where(and(activeRecord(Table), inArray(Table.offerId, offerIds)));
  }

  withProduct<T>(scope: IProductScope, operation: () => Promise<T>) {
    return withConsistencyTransaction(this.db, async () => {
      await this.db.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${"ecommerce:product-funnel:" + scope.storeId + ":" + scope.productId}, 0))`,
      );
      return operation();
    });
  }

  async assign(
    offerIds: string[],
    existing: (typeof Table.$inferSelect)[],
    funnelId: string,
  ) {
    const linked = new Set(existing.map(({ offerId }) => offerId));
    const changed = existing
      .filter((row) => row.funnelId !== funnelId)
      .map((row) => row.id);
    const missing = offerIds.filter((id) => !linked.has(id));
    if (changed.length) {
      await this.db
        .update(Table)
        .set({ funnelId })
        .where(and(activeRecord(Table), inArray(Table.id, changed)));
    }
    if (missing.length) {
      await this.db
        .insert(Table)
        .values(missing.map((offerId) => ({ offerId, funnelId })));
    }
  }
}
