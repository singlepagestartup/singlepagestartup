import "reflect-metadata";
import { injectable, injectFromBase } from "inversify";
import { and, eq, sql } from "drizzle-orm";
import {
  activeRecord,
  DatabaseRepository,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/models/execution/backend/repository/database";
@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async lockById(id: string) {
    await this.trackRead({ and: [{ column: "id", method: "eq", value: id }] });
    const [record] = await this.db
      .select()
      .from(Table)
      .where(and(activeRecord(Table), eq(Table.id, id)))
      .for("update");
    return record;
  }

  async atomic<T>(key: string, operation: () => Promise<T>): Promise<T> {
    const run = async () => {
      await this.db.execute(
        sql`select pg_advisory_xact_lock(hashtext(${"rbac.work:" + key}))`,
      );
      return operation();
    };
    return withConsistencyTransaction(this.db, run);
  }
}
