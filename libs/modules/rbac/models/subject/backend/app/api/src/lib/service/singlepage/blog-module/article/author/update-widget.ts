import { route as widgetOwnerRoute } from "@sps/social/relations/profiles-to-website-builder-module-widgets/sdk/model";

import {
  sameWidgetMaterial,
  type IArticleWidgetUpdateInput,
} from "@sps/rbac/models/subject/sdk/model";

import { articleUnavailable, localized } from "./utils";
import type { Service as AuthorArticles, IWidgetScope } from "./index";
export class Service {
  constructor(protected readonly articles: AuthorArticles) {}
  execute(scope: IWidgetScope, input: IArticleWidgetUpdateInput) {
    if (!scope.placementId) {
      return articleUnavailable();
    }
    return this.articles.withArticleLock(scope, async () => {
      const article = await this.articles.managedArticle(scope);
      const service = this.articles.blog.articlesToWebsiteBuilderModuleWidgets;
      const readPermissions = this.articles.readPermissions;
      const placements = await this.articles.managedPlacements(article.id);
      const owners = await this.articles.assertOwnedWidgets(
        scope.profileId,
        placements,
        true,
      );
      const target = placements.find((row) => row.id === scope.placementId);
      if (!target) return articleUnavailable();
      const needsText =
        input.title === undefined || input.description === undefined;
      const [saved] = needsText ? await service.articleWidgets([target]) : [];
      if (needsText && !saved) return articleUnavailable();
      const prepared = await this.articles.prepareWidget(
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
        !sameWidgetMaterial(previousMaterial, input.material)
          ? await readPermissions.current(
              scope,
              article,
              previous.websiteBuilderModuleWidgetId,
            )
          : undefined;
      const { placement } = await service.updateArticleWidget({
        ...data,
        placementId: previous.id,
        exclusive: true,
        owner: { route: widgetOwnerRoute, id: ownerId },
      });
      const widgetId = placement.websiteBuilderModuleWidgetId;
      const widgetService = this.articles.subject.modules.websiteBuilder.widget;
      if (state && input.material !== undefined) {
        if (previousMaterial) {
          await this.articles.preserveMaterialFileScope(
            article.id,
            [previous],
            previousMaterial,
          );
        }
        await widgetService.replaceWidgetMaterial(widgetId, input.material);
        return readPermissions.apply(scope, article, state);
      }
      return this.articles.detail(scope, article);
    });
  }
}
