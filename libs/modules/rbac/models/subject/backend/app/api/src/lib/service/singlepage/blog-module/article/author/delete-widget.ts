import { route as widgetOwnerRoute } from "@sps/social/relations/profiles-to-website-builder-module-widgets/sdk/model";
import type { Service as AuthorArticles, IWidgetScope } from "./index";
import { articleUnavailable } from "./utils";
export class Service {
  constructor(protected readonly articles: AuthorArticles) {}
  execute(scope: IWidgetScope) {
    return this.articles.withArticleLock(scope, async () => {
      const article = await this.articles.managedArticle(scope);
      const readPermissions = this.articles.readPermissions;
      const state = await readPermissions.current(scope, article);
      const placement = state.placements.find(
        (row) => row.id === scope.placementId,
      );
      if (!placement) return articleUnavailable();
      const service = this.articles.blog.articlesToWebsiteBuilderModuleWidgets;
      await this.articles.preserveMaterialFileScope(article.id, [placement]);
      await service.removeArticlePlacements(article.id, [placement.id], {
        route: widgetOwnerRoute,
        ownerIds: state.owners,
      });
      return readPermissions.apply(scope, article, state);
    });
  }
}
