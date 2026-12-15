import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { DatabaseRepository, type ISeedResult } from "@sps/shared-backend-api";
import { Table } from "@sps/blog/relations/articles-to-website-builder-module-widgets/backend/repository/database";
import { privateArticleWidgetPlacementVariant } from "@sps/blog/relations/articles-to-website-builder-module-widgets/sdk/model";
import { and, asc, eq, inArray, ne } from "drizzle-orm";

type TPlacementScope = "public" | "private" | "all";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  private scope: TPlacementScope = "public";

  private withScope(scope: TPlacementScope): Repository {
    return Object.assign(Object.create(this), { scope });
  }

  protected override get readScope() {
    switch (this.scope) {
      case "public":
        return ne(Table.variant, privateArticleWidgetPlacementVariant);
      case "private":
        return eq(Table.variant, privateArticleWidgetPlacementVariant);
      case "all":
        return undefined;
    }
  }

  async privatePlacementById(id: string) {
    const [row] = await this.withScope("private").find({
      params: {
        filters: { and: [{ column: "id", method: "eq", value: id }] },
        limit: 1,
      },
    });
    return row;
  }

  async privateMetadata(articleId: string, limit?: number, offset?: number) {
    await this.trackRead({
      and: [{ column: "articleId", method: "eq", value: articleId }],
    });
    return this.db
      .select({ id: Table.id, orderIndex: Table.orderIndex })
      .from(Table)
      .where(
        and(
          eq(Table.articleId, articleId),
          eq(Table.variant, privateArticleWidgetPlacementVariant),
        ),
      )
      .orderBy(asc(Table.orderIndex), asc(Table.id))
      .limit(Number(limit))
      .offset(Number(offset));
  }

  privatePlacements(articleId: string) {
    return this.withScope("private").find({
      params: {
        filters: {
          and: [{ column: "articleId", method: "eq", value: articleId }],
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

  privatePlacementsForWidget(widgetId: string) {
    return this.withScope("private").find({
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

  async deletePrivatePlacements(articleId: string, placementIds: string[]) {
    if (placementIds.length === 0) {
      return;
    }
    await this.db
      .delete(Table)
      .where(
        and(
          eq(Table.articleId, articleId),
          eq(Table.variant, privateArticleWidgetPlacementVariant),
          inArray(Table.id, placementIds),
        ),
      );
  }

  async isExclusivePlacement(widgetId: string) {
    const links = await this.withScope("all").find({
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
        limit: 2,
      },
    });
    return links.length === 1;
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
    return this.withScope("private").consumeFirstByField(
      "id",
      props.id,
      { orderIndex: props.orderIndex, updatedAt: new Date() },
      { and: [{ column: "articleId", method: "eq", value: props.articleId }] },
    );
  }

  override seed(props?: { seeds: ISeedResult[] }) {
    return this.inTransaction(() => super.seed(props));
  }
}
