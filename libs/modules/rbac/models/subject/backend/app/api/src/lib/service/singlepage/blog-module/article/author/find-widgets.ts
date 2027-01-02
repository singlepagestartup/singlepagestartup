import type { Service as AuthorArticles, IArticleScope } from "./index";
export class Service {
  constructor(protected readonly articles: AuthorArticles) {}
  async execute(scope: IArticleScope) {
    const article = await this.articles.managedArticle(scope);
    const { blocks } = await this.articles.widgetDetails(scope, article.id);
    return blocks;
  }
}
