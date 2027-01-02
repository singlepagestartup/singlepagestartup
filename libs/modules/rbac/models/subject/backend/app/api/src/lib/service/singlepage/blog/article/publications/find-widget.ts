import { articleUnavailable } from "./utils";
import type { Service as Publications, IWidgetScope } from "./index";
export class Service {
  constructor(protected readonly publications: Publications) {}
  async execute(scope: IWidgetScope) {
    const article = await this.publications.managedArticle(scope);
    const { blocks } = await this.publications.widgetDetails(
      scope,
      article.id,
      scope.placementId,
    );
    return blocks[0] ?? articleUnavailable();
  }
}
