import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { and, eq, inArray, sql } from "drizzle-orm";
import {
  activeRecord,
  withConsistencyTransaction,
  DatabaseRepository,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/models/role/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  withGrantLock<T>(key: string, operation: () => Promise<T>) {
    return withConsistencyTransaction(this.db, async () => {
      await this.db.execute(
        sql`SELECT pg_advisory_xact_lock(hashtext(${"rbac.role-grant:" + key}))`,
      );
      return operation();
    });
  }

  async storedByIds(ids: string[]) {
    if (!ids.length) return [];
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "id", method: "inArray", value: ids }],
    });
    return this.db
      .select()
      .from(Table)
      .where(inArray(Table.id, ids))
      .orderBy(Table.id)
      .for("update");
  }

  async lockActive(roles: string[]) {
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "id", method: "inArray", value: roles }],
    });
    const activeRoles = await this.db
      .select({ id: Table.id })
      .from(Table)
      .where(and(activeRecord(Table), inArray(Table.id, roles)))
      .orderBy(Table.id)
      .for("share");
    return activeRoles;
  }
}
