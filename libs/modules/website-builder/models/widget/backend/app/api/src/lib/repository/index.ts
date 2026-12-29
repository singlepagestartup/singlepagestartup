import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  consistencyContext,
  recordTableForRoute,
  activeRecord,
  trackRepositoryRead,
  DatabaseRepository,
  type ISeedResult,
} from "@sps/shared-backend-api";
import { Table } from "@sps/website-builder/models/widget/backend/repository/database";
import { and, eq, sql } from "drizzle-orm";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  /** A hidden placement still needs its widget on restore. Check every
   * registered placement under the widget lock, including other modules. */
  async isExclusivePlacement(
    widgetId: string,
    owner?: { route: string; id: string },
  ) {
    if (await this.hasLogicalReference(Table, widgetId)) return false;
    const placements = await this.db.execute<{
      topic: string;
      schema_name: string;
      table_name: string;
      column_name: string;
    }>(sql`
      select r.topic, n.nspname as schema_name, t.relname as table_name,
             r.columns->>'websiteBuilderModuleWidgetId' as column_name
        from sps_consistency.resource r
        join pg_class t on t.oid = to_regclass(r.resource)
        join pg_namespace n on n.oid = t.relnamespace
       where r.columns ? 'websiteBuilderModuleWidgetId'
    `);
    if (!placements.length) return false;
    // Include hidden placements in the dependency set. A module that has
    // not been mounted still participates in the SQL ownership check.
    const context = consistencyContext.getStore();
    if (context) {
      for (const { topic } of placements) {
        const placement = recordTableForRoute(
          "/api/" + topic.replaceAll(".", "/"),
        );
        if (!placement) {
          context.complete = false;
          continue;
        }
        await trackRepositoryRead(placement, this.db, {
          and: [
            {
              column: "websiteBuilderModuleWidgetId",
              method: "eq",
              value: widgetId,
            },
          ],
        });
      }
    }
    const checks = placements.map((row) => {
      const route = "/api/" + row.topic.replaceAll(".", "/");
      const excludeOwner =
        owner?.route === route ? sql` and id <> ${owner.id}` : sql.empty();
      return sql`
        select 1 from ${sql.identifier(row.schema_name)}.${sql.identifier(row.table_name)}
        where ${sql.identifier(row.column_name)} = ${widgetId}${excludeOwner}
      `;
    });
    const rows = await this.db.execute(sql`
      ${sql.join(checks, sql` union all `)} limit 2
    `);
    return rows.length === 1;
  }

  async lockById(id: string) {
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "id", method: "eq", value: id }],
    });
    const [widget] = await this.db
      .select({ id: Table.id })
      .from(Table)
      .where(and(activeRecord(Table), eq(Table.id, id)))
      .for("update");
    return widget;
  }

  override seed(props?: { seeds: ISeedResult[] }) {
    return this.inTransaction(() => super.seed(props));
  }
}
