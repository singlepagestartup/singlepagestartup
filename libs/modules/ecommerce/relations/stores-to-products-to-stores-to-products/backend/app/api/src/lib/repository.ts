import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  activeRecord,
  DatabaseRepository,
  consistencyContext,
  withConsistencyDatabase,
} from "@sps/shared-backend-api";
import { Table } from "@sps/ecommerce/relations/stores-to-products-to-stores-to-products/backend/repository/database";
import { and, eq, sql } from "drizzle-orm";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async withWriteLock<T>(work: () => Promise<T>) {
    if (consistencyContext.getStore()?.database) {
      return work();
    }
    return this.db.transaction((tx) => withConsistencyDatabase(tx, work));
  }

  async lockTargetService(targetStoresToProductsId: string) {
    await this.db.execute(
      sql`SELECT pg_advisory_xact_lock(hashtext(${`ecommerce.offer-service:${targetStoresToProductsId}`}))`,
    );
  }

  async lockById(id: string) {
    await this.trackRead({ and: [{ column: "id", method: "eq", value: id }] });
    const [record] = await this.db
      .select()
      .from(Table)
      .where(and(activeRecord(Table), eq(Table.id, id)))
      .for("update");
    return record;
  }
}
