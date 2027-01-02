import { route as widgetOwnerRoute } from "@sps/social/relations/profiles-to-website-builder-module-widgets/sdk/model";
import type { Service as Publications, IWidgetScope } from "./index";
import { articleUnavailable } from "./utils";
export class Service {
  constructor(protected readonly publications: Publications) {}
  execute(scope: IWidgetScope) {
    return this.publications.withArticleLock(scope, async () => {
      const article = await this.publications.managedArticle(scope);
      const audience = this.publications.audience;
      const state = await audience.current(scope, article);
      const placement = state.placements.find(
        (row) => row.id === scope.placementId,
      );
      if (!placement) return articleUnavailable();
      const service =
        this.publications.blog.articlesToWebsiteBuilderModuleWidgets;
      await this.publications.preserveMaterialFileScope(article.id, [
        placement,
      ]);
      await service.removePublicationPlacements(article.id, [placement.id], {
        route: widgetOwnerRoute,
        ownerIds: state.owners,
      });
      return audience.apply(scope, article, state);
    });
  }
}
