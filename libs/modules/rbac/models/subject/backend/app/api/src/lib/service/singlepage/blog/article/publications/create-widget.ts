import { type IPublicationWidgetInput } from "@sps/rbac/models/subject/sdk/model";

import type { Service as Publications, IArticleScope } from "./index";
export class Service {
  constructor(protected readonly publications: Publications) {}
  execute(scope: IArticleScope, input: IPublicationWidgetInput) {
    return this.publications.withArticleLock(scope, async () => {
      const article = await this.publications.privateArticle(scope);
      const service =
        this.publications.blog.articlesToWebsiteBuilderModuleWidgets;
      const placements = await service.privatePlacements(article.id);
      await this.publications.assertOwnedWidgets(
        scope.profileId,
        placements,
        true,
      );
      const prepared = await this.publications.prepareWidget(
        scope,
        input,
        article,
        placements,
      );
      if (!prepared) {
        return this.publications.detail(scope, article);
      }
      const { placement } = await service.createPrivateTextWidget(
        prepared.data,
      );
      const widgetId = placement.websiteBuilderModuleWidgetId;
      if (input.material) {
        await this.publications.subject.modules.websiteBuilder.widget.replacePublicationMaterial(
          widgetId,
          input.material,
        );
      }
      await this.publications.widgetOwners.create({
        data: {
          profileId: scope.profileId,
          websiteBuilderModuleWidgetId: widgetId,
          variant: "publication-owner",
        },
      });
      const roles = await this.publications.rolesForNewContent(
        scope,
        article,
        placements,
      );
      await this.publications.subject.publicationGrants.setPlacementRoles(
        [placement],
        roles,
        true,
      );

      return this.publications.detail(scope, article);
    });
  }
}
