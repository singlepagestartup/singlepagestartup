import type { Service as Publications } from "./index";
import type { IModel as IPlacement } from "@sps/blog/relations/articles-to-website-builder-module-widgets/sdk/model";
import { filter, groupBy, articleUnavailable } from "./utils";
export class Service {
  constructor(protected readonly publications: Publications) {}
  async execute(
    profileId: string,
    placements: readonly IPlacement[],
    lock = false,
  ) {
    const ids = placements.map(
      (placement) => placement.websiteBuilderModuleWidgetId,
    );
    if (!ids.length) {
      return new Map<string, string>();
    }
    const widgets = this.publications.subject.modules.websiteBuilder.widget;
    const service =
      this.publications.blog.articlesToWebsiteBuilderModuleWidgets;
    if (lock) {
      for (const id of [...ids].sort()) {
        await widgets.lockForPublication(id);
      }
    }
    const query = filter({ websiteBuilderModuleWidgetId: ids });
    let links = await this.publications.widgetOwners.find(query);
    if (lock) {
      for (const link of links) {
        await this.publications.widgetOwners.lockRecord(link.id);
      }
      links = await this.publications.widgetOwners.find(query);
    }
    const owners = groupBy(links, (link) => link.websiteBuilderModuleWidgetId);
    const ownerIds = new Map<string, string>();
    for (const placement of placements) {
      const widgetId = placement.websiteBuilderModuleWidgetId;
      const entries = owners.get(widgetId);
      if (
        entries?.length !== 1 ||
        entries[0].profileId !== profileId ||
        entries[0].variant !== "publication-owner"
      ) {
        return articleUnavailable();
      }
      const owner = entries[0];
      if (lock && !(await service.lockRecord(placement.id))) {
        return articleUnavailable();
      }
      const attached = await service.placementsForWidget(widgetId);
      const current = attached.find((link) => link.id === placement.id);
      if (
        !current ||
        current.articleId !== placement.articleId ||
        !["default", "private"].includes(current.variant) ||
        current.variant !== placement.variant ||
        current.orderIndex !== placement.orderIndex
      ) {
        return articleUnavailable();
      }
      ownerIds.set(widgetId, owner.id);
    }
    return ownerIds;
  }
}
