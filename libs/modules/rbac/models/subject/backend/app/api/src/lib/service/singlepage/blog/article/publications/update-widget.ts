import { route as widgetOwnerRoute } from "@sps/social/relations/profiles-to-website-builder-module-widgets/sdk/model";

import {
  samePublicationMaterial,
  type IPublicationWidgetUpdateInput,
} from "@sps/rbac/models/subject/sdk/model";

import { articleUnavailable, localized } from "./utils";
import type { Service as Publications, IWidgetScope } from "./index";
export class Service {
  constructor(protected readonly publications: Publications) {}
  execute(scope: IWidgetScope, input: IPublicationWidgetUpdateInput) {
    if (!scope.placementId) {
      return articleUnavailable();
    }
    return this.publications.withArticleLock(scope, async () => {
      const article = await this.publications.managedArticle(scope);
      const service =
        this.publications.blog.articlesToWebsiteBuilderModuleWidgets;
      const audience = this.publications.audience;
      const placements = await this.publications.managedPlacements(article.id);
      const owners = await this.publications.assertOwnedWidgets(
        scope.profileId,
        placements,
        true,
      );
      const target = placements.find((row) => row.id === scope.placementId);
      if (!target) return articleUnavailable();
      const needsText =
        input.title === undefined || input.description === undefined;
      const [saved] = needsText
        ? await service.publicationWidgets([target])
        : [];
      if (needsText && !saved) return articleUnavailable();
      const prepared = await this.publications.prepareWidget(
        scope,
        {
          ...input,
          title: input.title ?? localized(saved.widget.title),
          description: input.description ?? localized(saved.widget.description),
          orderIndex: target.orderIndex,
          visibility: target.variant === "private" ? "private" : "public",
        },
        article,
        placements,
        scope.placementId,
      );
      if (!prepared?.previous) {
        return articleUnavailable();
      }
      const { data, previous, previousMaterial } = prepared;
      const ownerId = owners.get(previous.websiteBuilderModuleWidgetId);
      if (!ownerId) {
        return articleUnavailable();
      }
      const state =
        input.material !== undefined &&
        !samePublicationMaterial(previousMaterial, input.material)
          ? await audience.current(
              scope,
              article,
              previous.websiteBuilderModuleWidgetId,
            )
          : undefined;
      const { placement } = await service.updatePublicationWidget({
        ...data,
        placementId: previous.id,
        exclusive: true,
        owner: { route: widgetOwnerRoute, id: ownerId },
      });
      const widgetId = placement.websiteBuilderModuleWidgetId;
      const widgetService =
        this.publications.subject.modules.websiteBuilder.widget;
      if (state && input.material !== undefined) {
        if (previousMaterial) {
          await this.publications.preserveMaterialFileScope(
            article.id,
            [previous],
            previousMaterial,
          );
        }
        await widgetService.replacePublicationMaterial(
          widgetId,
          input.material,
        );
        return audience.apply(scope, article, state);
      }
      return this.publications.detail(scope, article);
    });
  }
}
