import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  trackRepositoryRead,
  consistencyContext,
  recordTableForRoute,
  DatabaseRepository,
  type ISeedResult,
} from "@sps/shared-backend-api";
import { Table } from "@sps/blog/relations/articles-to-website-builder-module-widgets/backend/repository/database";
import { Table as Widget } from "@sps/website-builder/models/widget/backend/repository/database";
import { privateArticleWidgetPlacementVariant } from "@sps/blog/relations/articles-to-website-builder-module-widgets/sdk/model";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  privatePlacements(articleId: string) {
    return this.find({
      params: {
        filters: {
          and: [
            {
              column: "variant",
              method: "eq",
              value: privateArticleWidgetPlacementVariant,
            },
            { column: "articleId", method: "eq", value: articleId },
          ],
        },
        orderBy: {
          and: [
            { column: "orderIndex", method: "asc" },
            { column: "id", method: "asc" },
          ],
        },
      },
    });
  }

  placementsForWidget(widgetId: string) {
    return this.find({
      params: {
        filters: {
          and: [
            {
              column: "websiteBuilderModuleWidgetId",
              method: "eq",
              value: widgetId,
            },
          ],
        },
        orderBy: {
          and: [
            { column: "articleId", method: "asc" },
            { column: "orderIndex", method: "asc" },
            { column: "id", method: "asc" },
          ],
        },
      },
    });
  }

  async lockPrivatePlacements(articleId: string, placementIds: string[]) {
    await trackRepositoryRead(
      Table,
      this.db,
      { and: [{ column: "id", method: "inArray", value: placementIds }] },
      { endpoints: false },
    );
    return this.db
      .select({ id: Table.id, widgetId: Table.websiteBuilderModuleWidgetId })
      .from(Table)
      .where(
        and(
          isNull(Table.deletedAt),
          eq(Table.articleId, articleId),
          eq(Table.variant, privateArticleWidgetPlacementVariant),
          inArray(Table.id, placementIds),
        ),
      )
      .orderBy(Table.websiteBuilderModuleWidgetId, Table.id)
      .for("update");
  }

  /** A hidden placement still needs its widget on restore. Check every
   * registered placement under the widget lock, including other modules. */
  async isExclusivePlacement(widgetId: string) {
    if (await this.hasLogicalReference(Widget, widgetId)) return false;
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
        await trackRepositoryRead(
          placement,
          this.db,
          {
            and: [
              {
                column: "websiteBuilderModuleWidgetId",
                method: "eq",
                value: widgetId,
              },
            ],
          },
          { endpoints: false },
        );
      }
    }
    const checks = placements.map(
      (row) => sql`
      select 1 from ${sql.identifier(row.schema_name)}.${sql.identifier(row.table_name)}
      where ${sql.identifier(row.column_name)} = ${widgetId}
    `,
    );
    const rows = await this.db.execute(sql`
      ${sql.join(checks, sql` union all `)} limit 2
    `);
    return rows.length === 1;
  }

  createPrivatePlacement(
    data: Pick<
      typeof Table.$inferInsert,
      "articleId" | "websiteBuilderModuleWidgetId" | "orderIndex"
    >,
  ) {
    return this.insert({
      ...data,
      variant: privateArticleWidgetPlacementVariant,
    });
  }

  async updatePrivatePlacement(props: {
    id: string;
    articleId: string;
    orderIndex: number;
  }): Promise<typeof Table.$inferSelect | undefined> {
    return this.consumeFirstByField(
      "id",
      props.id,
      { orderIndex: props.orderIndex, updatedAt: new Date() },
      {
        and: [
          {
            column: "variant",
            method: "eq",
            value: privateArticleWidgetPlacementVariant,
          },
          { column: "articleId", method: "eq", value: props.articleId },
        ],
      },
    );
  }

  override seed(props?: { seeds: ISeedResult[] }) {
    return this.inTransaction(() => super.seed(props));
  }
}
