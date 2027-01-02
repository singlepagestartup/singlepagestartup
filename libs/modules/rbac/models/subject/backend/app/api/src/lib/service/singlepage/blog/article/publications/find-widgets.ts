import type { Service as Publications, IArticleScope } from "./index";
export class Service {
  constructor(protected readonly publications: Publications) {}
  async execute(scope: IArticleScope) {
    const article = await this.publications.managedArticle(scope);
    const { blocks } = await this.publications.widgetDetails(scope, article.id);
    return blocks;
  }
}
