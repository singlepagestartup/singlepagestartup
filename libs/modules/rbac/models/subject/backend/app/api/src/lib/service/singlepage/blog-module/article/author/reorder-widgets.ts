import type { IArticleWidgetOrderInput } from "@sps/rbac/models/subject/sdk/model";
import type { Service as AuthorArticles, IArticleScope } from "./index";
export class Service {
  constructor(protected readonly articles: AuthorArticles) {}
  async execute(scope: IArticleScope, input: IArticleWidgetOrderInput) {
    return this.articles.withArticleLock(scope, async () => {
      const article = await this.articles.managedArticle(scope);
      const service = this.articles.blog.articlesToWebsiteBuilderModuleWidgets;
      const placements = await this.articles.managedPlacements(article.id);
      await this.articles.assertOwnedWidgets(scope.profileId, placements, true);
      await service.reorderArticlePlacements(
        article.id,
        input.orderedPlacementIds,
        placements,
      );
      return this.articles.detail(scope, article);
    });
  }
}
