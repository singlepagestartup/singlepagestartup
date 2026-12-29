import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  activeRecord,
  DatabaseRepository,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { and, eq, sql } from "drizzle-orm";
import { Table } from "@sps/crm/models/funnel/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  transaction<T>(operation: () => Promise<T>) {
    return withConsistencyTransaction(this.db, operation);
  }

  async lockCreation(id: string) {
    const key = `crm:funnel:create:${id}`;
    await this.db.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${key}, 0))`,
    );
  }

  async lock(id: string, mode: "share" | "update") {
    await this.trackRead({ and: [{ column: "id", method: "eq", value: id }] });
    const [row] = await this.db
      .select({ id: Table.id })
      .from(Table)
      .where(and(activeRecord(Table), eq(Table.id, id)))
      .for(mode);
    return row;
  }

  lockById(id: string) {
    return this.lock(id, "update");
  }

  async bumpRevision(id: string, updatedAt: Date) {
    await this.db
      .update(Table)
      .set({ revision: sql`${Table.revision} + 1`, updatedAt })
      .where(and(activeRecord(Table), eq(Table.id, id)));
  }

  async createFunnel(data: typeof Table.$inferInsert) {
    const [row] = await this.db.insert(Table).values(data).returning();
    return row;
  }

  async replaceConfiguration(
    id: string,
    data: Partial<typeof Table.$inferInsert>,
  ) {
    const [row] = await this.db
      .update(Table)
      .set(data)
      .where(and(activeRecord(Table), eq(Table.id, id)))
      .returning();
    return row;
  }
}
