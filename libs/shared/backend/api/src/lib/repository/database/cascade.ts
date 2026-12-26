import {
  and,
  asc,
  eq,
  getTableColumns,
  getTableUniqueName,
  inArray,
  isNotNull,
} from "drizzle-orm";
import type { PgTableWithColumns } from "drizzle-orm/pg-core";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { cascadeDeletions } from "@sps/providers-db/schema";
import { trackRepositoryRead } from "./context";
import { activeRecord } from "./visibility";

type Table = PgTableWithColumns<any>;
type Database = PostgresJsDatabase<any>;
export type Membership = typeof cascadeDeletions.$inferSelect;
export class CascadeRepository {
  constructor(private readonly db: Database) {}

  async lock(table: Table, id: string) {
    await trackRepositoryRead(table, this.db, {
      and: [{ column: "id", method: "eq", value: id }],
    });
    const [row] = await this.db
      .select({ deletedAt: table.deletedAt })
      .from(table)
      .where(eq(table.id, id))
      .for("update");
    if (!row) {
      throw new Error("Conflict error. Cascade target is unavailable");
    }
    return row.deletedAt === null;
  }

  async placements(table: Table, owner: string, child: string, id: string) {
    const columns = getTableColumns(table);
    await trackRepositoryRead(table, this.db, {
      and: [{ column: owner, method: "eq", value: id }],
    });
    return this.db
      .select({ id: table.id, childId: columns[child] })
      .from(table)
      .where(and(eq(columns[owner], id), activeRecord(table)))
      .orderBy(asc(table.id))
      .for("update");
  }

  async archivedLinks(
    table: Table,
    owner: string,
    child: string,
    ids: string[],
  ) {
    const columns = getTableColumns(table);
    await trackRepositoryRead(table, this.db, {
      and: [{ column: "id", method: "inArray", value: ids }],
    });
    return this.db
      .select({
        id: table.id,
        ownerId: columns[owner],
        childId: columns[child],
      })
      .from(table)
      .where(and(inArray(table.id, ids), isNotNull(table.deletedAt)))
      .for("update");
  }

  async store(rows: Membership[]) {
    await this.db.insert(cascadeDeletions).values(rows);
  }

  async member(table: Table, id: string) {
    const [record] = await this.db
      .select()
      .from(cascadeDeletions)
      .where(
        and(
          eq(cascadeDeletions.resource, getTableUniqueName(table)),
          eq(cascadeDeletions.localId, id),
        ),
      );
    return record;
  }

  async members(operation: string) {
    return this.db
      .select()
      .from(cascadeDeletions)
      .where(eq(cascadeDeletions.operation, operation))
      .orderBy(asc(cascadeDeletions.position));
  }

  async forget(operation: string) {
    await this.db
      .delete(cascadeDeletions)
      .where(eq(cascadeDeletions.operation, operation));
  }
}
