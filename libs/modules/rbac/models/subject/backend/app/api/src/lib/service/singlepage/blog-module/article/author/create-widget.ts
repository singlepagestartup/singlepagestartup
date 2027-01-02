import { type IArticleWidgetInput } from "@sps/rbac/models/subject/sdk/model";

import type { Service as AuthorArticles, IArticleScope } from "./index";
export class Service {
  constructor(protected readonly articles: AuthorArticles) {}
  execute(scope: IArticleScope, input: IArticleWidgetInput) {
    return this.articles.withArticleLock(scope, async () => {
      const article = await this.articles.managedArticle(scope);
      const service = this.articles.blog.articlesToWebsiteBuilderModuleWidgets;
      const readPermissions = this.articles.readPermissions;
      const state = await readPermissions.current(scope, article);
      const { placements } = state;
      const prepared = await this.articles.prepareWidget(
        scope,
        input,
        article,
        placements,
      );
      if (!prepared) {
        return this.articles.detail(scope, article);
      }
      const { placement } = await service.createArticleWidget(prepared.data);
      const widgetId = placement.websiteBuilderModuleWidgetId;
      if (input.material) {
        await this.articles.subject.modules.websiteBuilder.widget.replaceWidgetMaterial(
          widgetId,
          input.material,
        );
      }
      await this.articles.widgetOwners.create({
        data: {
          profileId: scope.profileId,
          websiteBuilderModuleWidgetId: widgetId,
          variant: "publication-owner",
        },
      });
      return readPermissions.apply(scope, article, state);
    });
  }
}
