import type { IPublicationWidgetVisibilityInput } from "@sps/rbac/models/subject/sdk/model";
import type { Service as Publications, IWidgetScope } from "./index";
import { articleUnavailable } from "./utils";
export class Service {
  constructor(protected readonly publications: Publications) {}
  execute(scope: IWidgetScope, input: IPublicationWidgetVisibilityInput) {
    return this.publications.withArticleLock(scope, async () => {
      const article = await this.publications.managedArticle(scope);
      const audience = this.publications.audience;
      const state = await audience.current(scope, article);
      const placement = state.placements.find(
        (row) => row.id === scope.placementId,
      );
      if (!placement) return articleUnavailable();
      const service =
        this.publications.blog.articlesToWebsiteBuilderModuleWidgets;
      const open = input.visibility === "public";
      const changed = await service.update({
        id: placement.id,
        data: { variant: open ? "default" : "private" },
      });
      const material =
        await this.publications.subject.modules.websiteBuilder.widget.publicationMaterial(
          placement.websiteBuilderModuleWidgetId,
        );
      const widget =
        await this.publications.subject.modules.websiteBuilder.widget.update({
          id: placement.websiteBuilderModuleWidgetId,
          data: {
            variant:
              open && !material ? "content-rich" : "content-protected-rich",
          },
        });
      if (!changed || !widget) return articleUnavailable();
      return audience.apply(scope, article, state);
    });
  }
}
