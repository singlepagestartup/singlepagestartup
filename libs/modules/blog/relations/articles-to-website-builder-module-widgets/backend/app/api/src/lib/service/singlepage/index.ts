import { createModules } from "@sps/blog/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";

import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/blog/relations/articles-to-website-builder-module-widgets/backend/repository/database";

import type { Repository } from "../../repository";

interface IPublicationSlider {
  id?: string | null;
  fileIds: string[];
}

interface IPublicationWidget {
  hasMaterial?: boolean;
  articleId: string;
  orderIndex: number;
  title: Record<string, string>;
  subtitle?: Record<string, string>;
  description: Record<string, string>;
}

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  retainedForArticle(articleId: string) {
    return this.repository.retainedForArticle(articleId);
  }

  declare repository: Repository;

  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  private sliderPlacements(articleId: string) {
    return this.find({
      params: {
        filters: {
          and: [
            { column: "articleId", method: "eq", value: articleId },
            {
              column: "variant",
              method: "eq",
              value: "inline-slider",
            },
          ],
        },
      },
    });
  }

  async publicationSliders(articleId: string) {
    const placements = await this.sliderPlacements(articleId);
    const gallery = this.modules.websiteBuilder.widget.publicationSlider;
    const result = new Map<number, IPublicationSlider>();
    for (const { id, orderIndex, websiteBuilderModuleWidgetId } of placements) {
      if (result.has(orderIndex)) {
        throw new Error("Conflict error. Ambiguous publication carousel");
      }
      const fileIds = await gallery.files(websiteBuilderModuleWidgetId);
      result.set(orderIndex, { id, fileIds });
    }
    return result;
  }

  publicationPlacements(articleId: string) {
    return this.repository.publicationPlacements(articleId);
  }

  privatePlacements(articleId: string) {
    return this.repository.privatePlacements(articleId);
  }

  placementsForWidget(widgetId: string) {
    return this.repository.placementsForWidget(widgetId);
  }

  async publicationWidgets(placements: Array<typeof Table.$inferSelect>) {
    if (!placements.length) {
      return [];
    }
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

  createPublicationWidget({
    visibility,
    hasMaterial,
    articleId,
    orderIndex,
    title,
    subtitle,
    description,
  }: IPublicationWidget & { visibility: "public" | "private" }) {
    return this.repository.inTransaction(async () => {
      const widget =
        await this.modules.websiteBuilder.widget.createPublicationWidget({
          visibility,
          hasMaterial,
          title,
          ...(subtitle && { subtitle }),
          description,
        });
      const placement = await this.create({
        data: {
          variant: visibility === "public" ? "default" : "private",
          articleId,
          orderIndex,
          websiteBuilderModuleWidgetId: widget.id,
        },
      });
      return { placement, widget };
    });
  }

  isExclusivePlacement(
    widgetId: string,
    owner?: { route: string; id: string },
  ) {
    return this.modules.websiteBuilder.widget.isExclusivePlacement(
      widgetId,
      owner,
    );
  }

  updatePublicationWidget({
    visibility,
    hasMaterial,
    articleId,
    placementId,
    orderIndex,
    title,
    subtitle,
    description,
    exclusive,
    owner,
  }: IPublicationWidget & {
    visibility: "public" | "private";
    placementId: string;
    exclusive?: boolean;
    owner?: { route: string; id: string };
  }) {
    return this.repository.inTransaction(async () => {
      const placement = await this.repository.updatePublicationPlacement({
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
        !(await widgets.isExclusivePlacement(
          placement.websiteBuilderModuleWidgetId,
          owner,
        ))
      ) {
        throw new Error("Conflict error. Article Widget is shared");
      }
      const widget = await widgets.update({
        id: placement.websiteBuilderModuleWidgetId,
        data: {
          title,
          ...(subtitle && { subtitle }),
          description,
          variant:
            visibility === "public" && !hasMaterial
              ? "content-rich"
              : "content-protected-rich",
          adminTitle: title?.ru || title?.en || undefined,
        },
      });
      if (!widget) {
        throw new Error("Not Found error. Article Widget not found");
      }
      return { placement, widget };
    });
  }

  reorderPublicationPlacements(
    articleId: string,
    orderedPlacementIds: string[],
    placements: Array<typeof Table.$inferSelect>,
  ) {
    return this.repository.inTransaction(async () => {
      const byId = new Map(
        placements.map((placement) => [placement.id, placement]),
      );
      if (
        orderedPlacementIds.length !== placements.length ||
        new Set(orderedPlacementIds).size !== placements.length ||
        orderedPlacementIds.some((id) => !byId.has(id))
      ) {
        throw new Error("Conflict error. Publication sections changed");
      }

      for (const [orderIndex, id] of orderedPlacementIds.entries()) {
        if (byId.get(id)?.orderIndex === orderIndex) {
          continue;
        }
        const updated = await this.repository.updatePublicationPlacement({
          id,
          articleId,
          orderIndex,
        });
        if (!updated) {
          throw new Error("Conflict error. Publication sections changed");
        }
      }
    });
  }

  async removePublicationPlacements(
    articleId: string,
    placementIds: string[],
    ownership?: { route: string; ownerIds: ReadonlyMap<string, string> },
  ) {
    if (!placementIds.length) {
      return;
    }
    return this.repository.inTransaction(async () => {
      const placements = await this.repository.lockPublicationPlacements(
        articleId,
        placementIds,
      );
      const widgets = this.modules.websiteBuilder.widget;
      for (const { id, widgetId } of placements) {
        await widgets.lockForPublication(widgetId);
        const ownerId = ownership?.ownerIds.get(widgetId);
        const owner =
          ownerId && ownership
            ? { route: ownership.route, id: ownerId }
            : undefined;
        const exclusive = await widgets.isExclusivePlacement(widgetId, owner);
        await this.delete({ id });
        if (exclusive) {
          await widgets.removePublicationWidget(widgetId);
        }
      }
    });
  }
}
