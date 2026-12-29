import "reflect-metadata";
import { DatabaseRepository } from "@sps/shared-backend-api";
import { injectFromBase, injectable } from "inversify";
import { getTableColumns, inArray, sql } from "drizzle-orm";
import type { PgTable, PgTableWithColumns } from "drizzle-orm/pg-core";

@injectable()
@injectFromBase()
export class PublicationRepository<
  T extends PgTableWithColumns<any>,
> extends DatabaseRepository<T> {
  async insertPublication(rows: T["$inferInsert"][]) {
    if (!rows.length) return;
    await this.db.insert(this.Table).values(rows);
  }

  // A hidden or archived owner can reclaim the child on restore.
  async incomingPublicationLinks(field: string, ids: string[], limit: number) {
    await this.trackRead({
      and: [{ column: field, method: "inArray", value: ids }],
    });
    const columns = getTableColumns(this.Table as PgTable);
    const rows = await this.db
      .select({ id: sql<string>`${columns.id}` })
      .from(this.Table as PgTable)
      .where(inArray(columns[field], ids))
      .limit(limit);
    return rows.map(({ id }) => id);
  }
}
