import { createModules } from "@sps/blog/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { z } from "zod";
import { CRUDService, type FindServiceProps } from "@sps/shared-backend-api";
import { Table } from "@sps/blog/relations/articles-to-website-builder-module-widgets/backend/repository/database";
import { privateArticleWidgetPlacementVariant } from "@sps/blog/relations/articles-to-website-builder-module-widgets/sdk/model";
import type { Repository } from "../../repository";

interface IPrivateTextWidget {
  articleId: string;
  orderIndex: number;
  title: Record<string, string>;
  description: Record<string, string>;
}

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  declare repository: Repository;

  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  privatePlacementById(id: string) {
    return this.repository.privatePlacementById(id);
  }

  async findMetadata({ params }: FindServiceProps) {
    const and = params?.filters?.and;
    if (
      !Array.isArray(and) ||
      and.length !== 2 ||
      params?.filters?.or ||
      !and.some(
        (filter) =>
          filter?.column === "variant" &&
          filter.method === "eq" &&
          filter.value === privateArticleWidgetPlacementVariant,
      )
    ) {
      return undefined;
    }
    const article = and.find(
      (filter) => filter?.column === "articleId" && filter.method === "eq",
    );
    const id = z.uuid().safeParse(article?.value);
    if (!id.success) return undefined;
    return this.repository.privateMetadata(
      id.data,
      params?.limit,
      params?.offset,
    );
  }

  privatePlacements(articleId: string) {
    return this.repository.privatePlacements(articleId);
  }

  privatePlacementsForWidget(widgetId: string) {
    return this.repository.privatePlacementsForWidget(widgetId);
  }

  async privateWidgets(placements: Array<typeof Table.$inferSelect>) {
    const widgets = await this.modules.websiteBuilder.widget.findProtectedByIds(
      placements.map(
        ({ websiteBuilderModuleWidgetId }) => websiteBuilderModuleWidgetId,
      ),
    );
    const byId = new Map(widgets.map((widget) => [widget.id, widget]));
    return placements.flatMap((placement) => {
      const widget = byId.get(placement.websiteBuilderModuleWidgetId);
      return widget ? [{ placement, widget }] : [];
    });
  }

  createPrivateTextWidget({
    articleId,
    orderIndex,
    title,
    description,
  }: IPrivateTextWidget) {
    return this.repository.inTransaction(async () => {
      const widget =
        await this.modules.websiteBuilder.widget.createProtectedText({
          title,
          description,
        });
      const placement = await this.repository.createPrivatePlacement({
        articleId,
        orderIndex,
        websiteBuilderModuleWidgetId: widget.id,
      });
      return { placement, widget };
    });
  }

  updatePrivateTextWidget({
    articleId,
    placementId,
    orderIndex,
    title,
    description,
    exclusive,
  }: IPrivateTextWidget & { placementId: string; exclusive?: boolean }) {
    return this.repository.inTransaction(async () => {
      const placement = await this.repository.updatePrivatePlacement({
        id: placementId,
        articleId,
        orderIndex,
      });
      if (!placement) {
        throw new Error("Not Found error. Article Widget not found");
      }
      if (
        exclusive &&
        !(await this.repository.isExclusivePlacement(
          placement.websiteBuilderModuleWidgetId,
        ))
      ) {
        throw new Error("Conflict error. Article Widget is shared");
      }
      const widget =
        await this.modules.websiteBuilder.widget.updateProtectedText(
          placement.websiteBuilderModuleWidgetId,
          { title, description },
        );
      if (!widget) {
        throw new Error("Not Found error. Article Widget not found");
      }
      return { placement, widget };
    });
  }

  removePrivatePlacements(articleId: string, placementIds: string[]) {
    return this.repository.inTransaction(() =>
      this.repository.deletePrivatePlacements(articleId, placementIds),
    );
  }

  protected override insert(data: Record<string, unknown>) {
    if (data.variant === privateArticleWidgetPlacementVariant) {
      throw new Error(
        "Validation error. Create private Article Widgets through the Article operation",
      );
    }
    return super.insert(data);
  }

  override async update(props: {
    id: string;
    data: Partial<typeof Table.$inferSelect>;
  }) {
    if (props.data.variant === privateArticleWidgetPlacementVariant) {
      throw new Error(
        "Validation error. Update private Article Widgets through the Article operation",
      );
    }
    return super.update(props);
  }
}
