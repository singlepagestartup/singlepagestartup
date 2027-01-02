import type { Service as Publications, IWidgetScope } from "./index";
import { articleUnavailable } from "./utils";
export class Service {
  constructor(protected readonly publications: Publications) {}
  async execute(scope: IWidgetScope) {
    const article = await this.publications.managedArticle(scope);
    const placements = await this.publications.managedPlacements(article.id);
    const placement = placements.find(({ id }) => id === scope.placementId);
    if (!placement) {
      return articleUnavailable();
    }
    await this.publications.assertOwnedWidgets(scope.profileId, [placement]);
  }
}
