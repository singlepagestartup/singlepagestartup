import { createModules } from "@sps/blog/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService, type ISeedResult } from "@sps/shared-backend-api";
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

  configurePrivateWidgetGuard() {
    this.modules.websiteBuilder.widget.configureProtectedWidgetGuard({
      predicate: (widgetId) =>
        this.repository.privateWidgetPlacementExists(widgetId),
      trackRead: () => this.repository.trackPrivateWidgetPlacements(),
      protectedSeedWidgetIds: () => this.repository.protectedSeedWidgetIds(),
    });
  }

  privatePlacements(articleId: string) {
    return this.repository.privatePlacements(articleId);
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

  async preservePrivateWidgets(articleId: string) {
    const placements = await this.privatePlacements(articleId);
    await this.modules.websiteBuilder.widget.markProtectedText(
      placements.map(
        ({ websiteBuilderModuleWidgetId }) => websiteBuilderModuleWidgetId,
      ),
    );
  }

  removePrivatePlacements(articleId: string, placementIds: string[]) {
    return this.repository.inTransaction(async () => {
      const placements = await this.repository.lockPrivatePlacements(
        articleId,
        placementIds,
      );
      if (placements.length === 0) {
        return;
      }
      // Older Widgets rely on the placement for protection until their variant is set.
      await this.modules.websiteBuilder.widget.markProtectedText(
        placements.map(
          ({ websiteBuilderModuleWidgetId }) => websiteBuilderModuleWidgetId,
        ),
      );
      await this.repository.deletePrivatePlacements(
        articleId,
        placements.map(({ id }) => id),
      );
    });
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

  override seed(props?: { seeds: ISeedResult[] }) {
    return this.repository.inTransaction(() =>
      this.repository.seedPrivatePlacements(props, (ids) =>
        this.modules.websiteBuilder.widget.markProtectedText(ids),
      ),
    );
  }
}
