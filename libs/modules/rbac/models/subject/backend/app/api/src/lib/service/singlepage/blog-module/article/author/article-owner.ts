import type { Service as AuthorArticles, IArticleScope } from "./index";
import { articleUnavailable } from "./utils";
export class Service {
  constructor(protected readonly articles: AuthorArticles) {}
  async execute(scope: IArticleScope) {
    await this.articles.assertProfile(scope);
    if (!(await this.articles.ownsManagedArticle(scope))) {
      return articleUnavailable();
    }
    const article = await this.articles.blog.article.findById({
      id: scope.articleId,
    });
    if (!article || !this.articles.isAuthorArticle(article)) {
      return articleUnavailable();
    }
    return article;
  }
}
