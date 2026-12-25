import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  trackRepositoryRead,
  DatabaseRepository,
  type ISeedResult,
} from "@sps/shared-backend-api";
import { Table } from "@sps/blog/relations/articles-to-website-builder-module-widgets/backend/repository/database";
import { privateArticleWidgetPlacementVariant } from "@sps/blog/relations/articles-to-website-builder-module-widgets/sdk/model";
import { and, eq, inArray, isNull } from "drizzle-orm";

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

  async deletePrivatePlacements(articleId: string, placementIds: string[]) {
    if (placementIds.length === 0) {
      return;
    }
    await this.inTransaction(async () => {
      await trackRepositoryRead(
        Table,
        this.db,
        { and: [{ column: "id", method: "inArray", value: placementIds }] },
        { endpoints: false },
      );
      const rows = await this.db
        .select({ id: Table.id })
        .from(Table)
        .where(
          and(
            isNull(Table.deletedAt),
            eq(Table.articleId, articleId),
            eq(Table.variant, privateArticleWidgetPlacementVariant),
            inArray(Table.id, placementIds),
          ),
        )
        .orderBy(Table.id)
        .for("update");
      for (const { id } of rows) {
        await this.delete({ id });
      }
    });
  }

  async isExclusivePlacement(widgetId: string) {
    const links = await this.find({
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
