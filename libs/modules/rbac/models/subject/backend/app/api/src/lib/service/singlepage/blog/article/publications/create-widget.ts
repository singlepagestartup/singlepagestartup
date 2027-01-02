import { type IPublicationWidgetInput } from "@sps/rbac/models/subject/sdk/model";

import type { Service as Publications, IArticleScope } from "./index";
export class Service {
  constructor(protected readonly publications: Publications) {}
  execute(scope: IArticleScope, input: IPublicationWidgetInput) {
    return this.publications.withArticleLock(scope, async () => {
      const article = await this.publications.managedArticle(scope);
      const service =
        this.publications.blog.articlesToWebsiteBuilderModuleWidgets;
      const audience = this.publications.audience;
      const state = await audience.current(scope, article);
      const { placements } = state;
      const prepared = await this.publications.prepareWidget(
        scope,
        input,
        article,
        placements,
      );
      if (!prepared) {
        return this.publications.detail(scope, article);
      }
      const { placement } = await service.createPublicationWidget(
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
      return audience.apply(scope, article, state);
    });
  }
}
