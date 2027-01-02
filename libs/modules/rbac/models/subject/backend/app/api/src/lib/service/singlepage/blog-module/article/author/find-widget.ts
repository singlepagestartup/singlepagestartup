import { articleUnavailable } from "./utils";
import type { Service as AuthorArticles, IWidgetScope } from "./index";
export class Service {
  constructor(protected readonly articles: AuthorArticles) {}
  async execute(scope: IWidgetScope) {
    const article = await this.articles.managedArticle(scope);
    const { blocks } = await this.articles.widgetDetails(
      scope,
      article.id,
      scope.placementId,
    );
    return blocks[0] ?? articleUnavailable();
  }
}
