import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  DatabaseRepository,
  readDump,
  trackRepositoryRead,
  type ISeedResult,
} from "@sps/shared-backend-api";
import { Table } from "@sps/blog/relations/articles-to-website-builder-module-widgets/backend/repository/database";
import { privateArticleWidgetPlacementVariant } from "@sps/blog/relations/articles-to-website-builder-module-widgets/sdk/model";
import {
  and,
  eq,
  exists,
  inArray,
  ne,
  sql,
  type SQLWrapper,
} from "drizzle-orm";

type TPlacementScope = "public" | "private" | "seed";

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
      case "seed":
        return undefined;
    }
  }

  privateWidgetPlacementExists(widgetId: SQLWrapper) {
    const matches = and(
      eq(Table.websiteBuilderModuleWidgetId, widgetId),
      eq(Table.variant, privateArticleWidgetPlacementVariant),
    );
    return exists(sql`(select 1 from ${Table} where ${matches})`);
  }

  trackPrivateWidgetPlacements() {
    return trackRepositoryRead(Table, this.db);
  }

  async protectedSeedWidgetIds() {
    const snapshot = await readDump<typeof Table.$inferSelect>(
      this.configuration.repository.dump.directory,
    );
    return new Set(
      snapshot
        .filter(
          ({ variant }) => variant === privateArticleWidgetPlacementVariant,
        )
        .map(
          ({ websiteBuilderModuleWidgetId }) => websiteBuilderModuleWidgetId,
        ),
    );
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

  private privatePlacementSelection(articleId: string, placementIds: string[]) {
    return and(
      eq(Table.articleId, articleId),
      eq(Table.variant, privateArticleWidgetPlacementVariant),
      inArray(Table.id, placementIds),
    );
  }

  lockPrivatePlacements(articleId: string, placementIds: string[]) {
    return this.db
      .select({
        id: Table.id,
        websiteBuilderModuleWidgetId: Table.websiteBuilderModuleWidgetId,
      })
      .from(Table)
      .where(this.privatePlacementSelection(articleId, placementIds))
      .orderBy(Table.id)
      .for("update");
  }

  async deletePrivatePlacements(articleId: string, placementIds: string[]) {
    await this.db
      .delete(Table)
      .where(this.privatePlacementSelection(articleId, placementIds));
  }

  async isExclusivePlacement(widgetId: string) {
    const links = await this.withScope("seed").find({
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

  seedPrivatePlacements(
    props: { seeds: ISeedResult[] } | undefined,
    markProtected: (ids: string[]) => Promise<void>,
  ) {
    const seed = this.withScope("seed");
    return super.seed.call(seed, props, {
      insert: async (data) => {
        if (data.variant === privateArticleWidgetPlacementVariant) {
          await markProtected([data.websiteBuilderModuleWidgetId]);
        }
        return seed.insert(data);
      },
      update: async (id, data) => {
        if (data.variant === privateArticleWidgetPlacementVariant) {
          await markProtected([data.websiteBuilderModuleWidgetId]);
        }
        return seed.updateFirstByField("id", id, data);
      },
    });
  }
}
