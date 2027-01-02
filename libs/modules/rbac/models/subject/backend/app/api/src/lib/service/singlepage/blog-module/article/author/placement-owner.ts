import type { Service as AuthorArticles, IWidgetScope } from "./index";
import { articleUnavailable } from "./utils";
export class Service {
  constructor(protected readonly articles: AuthorArticles) {}
  async execute(scope: IWidgetScope) {
    const article = await this.articles.managedArticle(scope);
    const placements = await this.articles.managedPlacements(article.id);
    const placement = placements.find(({ id }) => id === scope.placementId);
    if (!placement) {
      return articleUnavailable();
    }
    await this.articles.assertOwnedWidgets(scope.profileId, [placement]);
  }
}
