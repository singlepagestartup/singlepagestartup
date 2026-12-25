import {
  and,
  asc,
  eq,
  getTableColumns,
  getTableUniqueName,
  inArray,
  isNotNull,
} from "drizzle-orm";
import type { PgColumn, PgTableWithColumns } from "drizzle-orm/pg-core";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { cascadeDeletions } from "@sps/providers-db/schema";
import { trackRepositoryRead } from "./context";
import { activeRecord } from "./visibility";

type Table = PgTableWithColumns<any>;
type Database = PostgresJsDatabase<any>;
export type Membership = typeof cascadeDeletions.$inferSelect;
export interface IReference {
  table: Table;
  column: PgColumn;
  discriminator?: { column: PgColumn; value: string };
}

export class CascadeRepository {
  constructor(private readonly db: Database) {}

  async lock(table: Table, id: string, variants?: readonly string[]) {
    await trackRepositoryRead(table, this.db, {
      and: [{ column: "id", method: "eq", value: id }],
    });
    const [row] = await this.db
      .select({ id: table.id })
      .from(table)
      .where(
        and(
          eq(table.id, id),
          activeRecord(table),
          variants && inArray(table.variant, [...variants]),
        ),
      )
      .for("update");
    if (!row) {
      throw new Error("Conflict error. Cascade target is unavailable");
    }
  }

  async placements(
    table: Table,
    owner: string,
    child: string,
    id: string,
    variants?: readonly string[],
  ) {
    const columns = getTableColumns(table);
    await trackRepositoryRead(table, this.db, {
      and: [{ column: owner, method: "eq", value: id }],
    });
    return this.db
      .select({ id: table.id, childId: columns[child] })
      .from(table)
      .where(
        and(
          eq(columns[owner], id),
          activeRecord(table),
          variants && inArray(columns.variant, [...variants]),
        ),
      )
      .orderBy(asc(table.id))
      .for("update");
  }

  // Read under the child lock. Even a hidden placement outside this branch
  // can need the record again on restore.
  async incoming(id: string, references: IReference[]) {
    const links: { table: Table; id: string }[] = [];
    for (const { table, column, discriminator } of references) {
      await trackRepositoryRead(table, this.db, undefined, {
        endpoints: false,
      });
      const rows = await this.db
        .select({ id: table.id })
        .from(table)
        .where(
          and(
            eq(column, id),
            discriminator && eq(discriminator.column, discriminator.value),
          ),
        );
      for (const row of rows) links.push({ table, id: row.id });
    }
    return links;
  }

  async archivedLinks(
    table: Table,
    owner: string,
    child: string,
    ids: string[],
    variants?: readonly string[],
  ) {
    const columns = getTableColumns(table);
    await trackRepositoryRead(
      table,
      this.db,
      { and: [{ column: "id", method: "inArray", value: ids }] },
      { endpoints: false },
    );
    return this.db
      .select({
        id: table.id,
        ownerId: columns[owner],
        childId: columns[child],
      })
      .from(table)
      .where(
        and(
          inArray(table.id, ids),
          isNotNull(table.deletedAt),
          variants && inArray(columns.variant, [...variants]),
        ),
      )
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
