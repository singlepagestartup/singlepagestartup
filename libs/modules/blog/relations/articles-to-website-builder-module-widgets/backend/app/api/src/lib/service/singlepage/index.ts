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

interface IPrivateTextWidget {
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

  // The article lock covers placement order, the widget graph and the saved body.
  async replacePublicationSliders(
    articleId: string,
    blocks: IPublicationSlider[],
  ) {
    return this.repository.inTransaction(async () => {
      const placements = await this.sliderPlacements(articleId);
      const remaining = new Map(placements.map((link) => [link.id, link]));
      const gallery = this.modules.websiteBuilder.widget.publicationSlider;
      type Gallery = Awaited<ReturnType<typeof gallery.create>>;
      const sliders: (Omit<Gallery, "slides"> & { placementId: string })[] = [];
      const slides: Gallery["slides"] = [];
      for (const [orderIndex, block] of blocks.entries()) {
        if (!block.id) {
          const { slides: added, ...slider } = await gallery.create(
            block.fileIds,
          );
          const created = await this.create({
            data: {
              articleId,
              websiteBuilderModuleWidgetId: slider.widgetId,
              variant: "inline-slider",
              orderIndex,
            },
          });
          sliders.push({ ...slider, placementId: created.id });
          slides.push(...added);
          continue;
        }
        const placement = remaining.get(block.id);
        if (!placement) {
          throw new Error(
            "Conflict error. Publication carousel is unavailable",
          );
        }
        remaining.delete(placement.id);
        slides.push(
          ...(await gallery.replace(
            placement.websiteBuilderModuleWidgetId,
            block.fileIds,
          )),
        );
        if (placement.orderIndex !== orderIndex) {
          await this.update({ id: placement.id, data: { orderIndex } });
        }
      }
      for (const placement of remaining.values()) {
        await gallery.replace(placement.websiteBuilderModuleWidgetId, []);
        await this.delete({ id: placement.id });
      }
      return { sliders, slides };
    });
  }

  privatePlacements(articleId: string) {
    return this.repository.privatePlacements(articleId);
  }

  placementsForWidget(widgetId: string) {
    return this.repository.placementsForWidget(widgetId);
  }

  async privateWidgets(placements: Array<typeof Table.$inferSelect>) {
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

  createPrivateTextWidget({
    articleId,
    orderIndex,
    title,
    subtitle,
    description,
  }: IPrivateTextWidget) {
    return this.repository.inTransaction(async () => {
      const widget =
        await this.modules.websiteBuilder.widget.createPublicationWidget({
          title,
          ...(subtitle && { subtitle }),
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

  isExclusivePlacement(
    widgetId: string,
    owner?: { route: string; id: string },
  ) {
    return this.repository.isExclusivePlacement(widgetId, owner);
  }

  updatePrivateTextWidget({
    articleId,
    placementId,
    orderIndex,
    title,
    subtitle,
    description,
    exclusive,
    owner,
  }: IPrivateTextWidget & {
    placementId: string;
    exclusive?: boolean;
    owner?: { route: string; id: string };
  }) {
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
          adminTitle: title?.ru || title?.en || undefined,
        },
      });
      if (!widget) {
        throw new Error("Not Found error. Article Widget not found");
      }
      return { placement, widget };
    });
  }

  reorderPrivatePlacements(articleId: string, orderedPlacementIds: string[]) {
    return this.repository.inTransaction(async () => {
      const placements = await this.repository.privatePlacements(articleId);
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
        const updated = await this.repository.updatePrivatePlacement({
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

  async removePrivatePlacements(
    articleId: string,
    placementIds: string[],
    ownership?: { route: string; ownerIds: ReadonlyMap<string, string> },
  ) {
    if (!placementIds.length) {
      return;
    }
    return this.repository.inTransaction(async () => {
      const placements = await this.repository.lockPrivatePlacements(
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
        const exclusive = await this.repository.isExclusivePlacement(
          widgetId,
          owner,
        );
        await this.delete({ id });
        if (exclusive) {
          await widgets.removePublicationWidget(widgetId);
        }
      }
    });
  }
}
