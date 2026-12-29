import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  activeRecord,
  DatabaseRepository,
  type IReadProjection,
  withConsistencyTransaction,
  consistencyContext,
} from "@sps/shared-backend-api";
import { Table } from "@sps/ecommerce/relations/stores-to-products/backend/repository/database";
import { and, asc, eq, inArray } from "drizzle-orm";
@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  taskHistoryProjection(alias: string) {
    return this.scopedProjection(alias, undefined, true, null, {
      id: Table.id,
      storeId: Table.storeId,
      productId: Table.productId,
    }) as unknown as IReadProjection<
      Pick<typeof Table.$inferSelect, "id" | "storeId" | "productId">
    >;
  }

  async lockOffers(props: { offerIds: string[] }): Promise<void> {
    if (!consistencyContext.getStore()?.database) {
      throw new Error(
        "Conflict error. Offer locks require an owner transaction",
      );
    }
    const ids = [...new Set(props.offerIds)].sort();
    if (!ids.length) {
      return;
    }
    await this.trackRead({
      and: [{ column: "id", method: "inArray", value: ids }],
    });
    const rows = await this.db
      .select({ id: Table.id })
      .from(Table)
      .where(and(activeRecord(Table), this.readScope, inArray(Table.id, ids)))
      .orderBy(asc(Table.id))
      .for("update");
    if (rows.length !== ids.length) {
      throw new Error("Not Found error. A reserved offer is missing");
    }
  }

  atomic<T>(run: () => Promise<T>): Promise<T> {
    if (consistencyContext.getStore()?.database) {
      return run();
    }
    return withConsistencyTransaction(this.db, run);
  }
  async lockOffer(id: string) {
    await this.trackRead({ and: [{ column: "id", method: "eq", value: id }] });
    const [offer] = await this.db
      .select()
      .from(Table)
      .where(and(activeRecord(Table), eq(Table.id, id)))
      .for("update");
    return offer;
  }
}
