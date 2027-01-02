import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  trackRepositoryRead,
  DatabaseRepository,
} from "@sps/shared-backend-api";
import { Table } from "@sps/blog/relations/articles-to-website-builder-module-widgets/backend/repository/database";

import { and, eq, inArray, isNull } from "drizzle-orm";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async retainedForArticle(articleId: string) {
    // A hidden article still owns its non-deleted placements.
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "articleId", method: "eq", value: articleId }],
    });
    return this.db
      .select()
      .from(Table)
      .where(and(eq(Table.articleId, articleId), isNull(Table.deletedAt)));
  }

  privatePlacements(articleId: string) {
    return this.publicationPlacements(articleId, ["private"]);
  }

  publicationPlacements(articleId: string, variants = ["default", "private"]) {
    return this.find({
      params: {
        filters: {
          and: [
            {
              column: "variant",
              method: "inArray",
              value: variants,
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

  async lockPublicationPlacements(articleId: string, placementIds: string[]) {
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "id", method: "inArray", value: placementIds }],
    });
    return this.db
      .select({ id: Table.id, widgetId: Table.websiteBuilderModuleWidgetId })
      .from(Table)
      .where(
        and(
          isNull(Table.deletedAt),
          eq(Table.articleId, articleId),
          inArray(Table.variant, ["default", "private"]),
          inArray(Table.id, placementIds),
        ),
      )
      .orderBy(Table.websiteBuilderModuleWidgetId, Table.id)
      .for("update");
  }

  async updatePublicationPlacement(props: {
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
            method: "inArray",
            value: ["default", "private"],
          },
          { column: "articleId", method: "eq", value: props.articleId },
        ],
      },
    );
  }
}
