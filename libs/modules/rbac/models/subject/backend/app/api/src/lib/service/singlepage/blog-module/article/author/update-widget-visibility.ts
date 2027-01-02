import type { IArticleWidgetVisibilityInput } from "@sps/rbac/models/subject/sdk/model";
import type { Service as AuthorArticles, IWidgetScope } from "./index";
import { articleUnavailable } from "./utils";
export class Service {
  constructor(protected readonly articles: AuthorArticles) {}
  execute(scope: IWidgetScope, input: IArticleWidgetVisibilityInput) {
    return this.articles.withArticleLock(scope, async () => {
      const article = await this.articles.managedArticle(scope);
      const readPermissions = this.articles.readPermissions;
      const state = await readPermissions.current(scope, article);
      const placement = state.placements.find(
        (row) => row.id === scope.placementId,
      );
      if (!placement) return articleUnavailable();
      const service = this.articles.blog.articlesToWebsiteBuilderModuleWidgets;
      const open = input.visibility === "public";
      const changed = await service.update({
        id: placement.id,
        data: { variant: open ? "default" : "private" },
      });
      const material =
        await this.articles.subject.modules.websiteBuilder.widget.widgetMaterial(
          placement.websiteBuilderModuleWidgetId,
        );
      const widget =
        await this.articles.subject.modules.websiteBuilder.widget.update({
          id: placement.websiteBuilderModuleWidgetId,
          data: {
            variant:
              open && !material ? "content-rich" : "content-protected-rich",
          },
        });
      if (!changed || !widget) return articleUnavailable();
      return readPermissions.apply(scope, article, state);
    });
  }
}
