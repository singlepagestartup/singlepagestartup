import { createModules } from "@sps/blog/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";

import { CRUDService, withRecordCreationScope } from "@sps/shared-backend-api";
import { Table } from "@sps/blog/relations/articles-to-website-builder-module-widgets/backend/repository/database";

import { route } from "@sps/blog/relations/articles-to-website-builder-module-widgets/sdk/model";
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

  privatePlacements(articleId: string) {
    return this.repository.privatePlacements(articleId);
  }

  placementsForWidget(widgetId: string) {
    return this.repository.placementsForWidget(widgetId);
  }

  async privateWidgets(placements: Array<typeof Table.$inferSelect>) {
    if (!placements.length) return [];
    const ids = placements.map(
      (placement) => placement.websiteBuilderModuleWidgetId,
    );
    const widgets = await this.modules.websiteBuilder.widget.find({
      params: {
        filters: {
          and: [{ column: "id", method: "inArray", value: ids }],
        },
      },
    });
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
        await this.modules.websiteBuilder.widget.createPublicationWidget({
          title,
          description,
        });
      const placement = await withRecordCreationScope(route, false, () =>
        this.repository.createPrivatePlacement({
          articleId,
          orderIndex,
          websiteBuilderModuleWidgetId: widget.id,
        }),
      );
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
      const widgets = this.modules.websiteBuilder.widget;
      await widgets.lockForPublication(placement.websiteBuilderModuleWidgetId);
      if (
        exclusive &&
        !(await this.repository.isExclusivePlacement(
          placement.websiteBuilderModuleWidgetId,
        ))
      ) {
        throw new Error("Conflict error. Article Widget is shared");
      }
      const widget = await widgets.update({
        id: placement.websiteBuilderModuleWidgetId,
        data: {
          title,
          description,
          adminTitle: title?.ru || title?.en || undefined,
        },
      });
      if (!widget) {
        throw new Error("Not Found error. Article Widget not found");
      }
      return { placement, widget };
    });
  }

  async removePrivatePlacements(articleId: string, placementIds: string[]) {
    if (!placementIds.length) return;
    return this.repository.inTransaction(async () => {
      const placements = await this.repository.lockPrivatePlacements(
        articleId,
        placementIds,
      );
      const widgets = this.modules.websiteBuilder.widget;
      for (const { id, widgetId } of placements) {
        await widgets.lockForPublication(widgetId);
        const exclusive = await this.repository.isExclusivePlacement(widgetId);
        await this.delete({ id });
        if (exclusive) await widgets.removePublicationWidget(widgetId);
      }
    });
  }
}
