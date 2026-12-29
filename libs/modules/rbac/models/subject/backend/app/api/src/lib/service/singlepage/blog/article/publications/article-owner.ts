import type { Service as Publications, IArticleScope } from "./index";
import { articleUnavailable } from "./utils";
export class Service {
  constructor(protected readonly publications: Publications) {}
  async execute(scope: IArticleScope) {
    await this.publications.assertProfile(scope);
    if (!(await this.publications.ownsManagedArticle(scope))) {
      return articleUnavailable();
    }
    const article = await this.publications.blog.article.findById({
      id: scope.articleId,
    });
    if (!article || !this.publications.isPublication(article)) {
      return articleUnavailable();
    }
    return article;
  }
}
