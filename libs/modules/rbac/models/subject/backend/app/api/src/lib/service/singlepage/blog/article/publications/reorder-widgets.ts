import type { IPublicationWidgetOrderInput } from "@sps/rbac/models/subject/sdk/model";
import type { Service as Publications, IArticleScope } from "./index";
export class Service {
  constructor(protected readonly publications: Publications) {}
  async execute(scope: IArticleScope, input: IPublicationWidgetOrderInput) {
    return this.publications.withArticleLock(scope, async () => {
      const article = await this.publications.managedArticle(scope);
      const service =
        this.publications.blog.articlesToWebsiteBuilderModuleWidgets;
      const placements = await this.publications.managedPlacements(article.id);
      await this.publications.assertOwnedWidgets(
        scope.profileId,
        placements,
        true,
      );
      await service.reorderPublicationPlacements(
        article.id,
        input.orderedPlacementIds,
        placements,
      );
      return this.publications.detail(scope, article);
    });
  }
}
