import { widgetMaterialFileIds } from "@sps/website-builder/models/widget/sdk/model";
import { linkedProductIds } from "./utils";
import type { Service as AuthorArticles, IDeleteArticleScope } from "./index";
export class Service {
  constructor(protected readonly articles: AuthorArticles) {}
  execute(scope: IDeleteArticleScope) {
    return this.articles.withArticleLock(scope, async () => {
      const article = await this.articles.managedArticle(scope);
      const [placements, files, access] = await Promise.all([
        this.articles.managedPlacements(article.id),
        this.articles.files(scope.subjectId, article.id, scope.cascade),
        this.articles.accessProducts(article.id),
      ]);
      if (scope.cascade) {
        await this.articles.assertOwnedWidgets(
          scope.profileId,
          placements,
          true,
        );
      }
      const restricted = placements.filter((row) => row.variant === "private");
      const usedFiles = new Set<string>();
      const openFiles = new Set<string>();
      if (article.variant !== "hidden") {
        for (const row of placements) {
          const material =
            await this.articles.subject.modules.websiteBuilder.widget.widgetMaterial(
              row.websiteBuilderModuleWidgetId,
            );
          if (material)
            for (const id of widgetMaterialFileIds(material)) {
              usedFiles.add(id);
              if (row.variant === "default") openFiles.add(id);
            }
        }
      }
      if (restricted.length || files.length) {
        await this.articles.existingRoles(
          scope.subjectId,
          article.variant === "hidden" ? [] : linkedProductIds(access),
          restricted,
          files
            .filter(
              ({ file, placement }) =>
                !openFiles.has(file.id) &&
                (article.variant === "hidden" ||
                  placement.variant === "private" ||
                  usedFiles.has(file.id)),
            )
            .map(({ placement }) => placement.id),
        );
      }

      // A cascade can hide nested slide links before it reaches the placement.
      // Revoke public reads while the complete graph is still reachable.
      if (scope.cascade && article.variant !== "hidden") {
        for (const row of placements) {
          if (row.variant === "default")
            await this.articles.subject.articleGrants.synchronizeWidget(
              row,
              false,
              article.id,
            );
        }
      }
      await this.articles.blog.article.delete(
        scope.cascade ? { id: article.id, cascade: true } : { id: article.id },
      );
      return { id: article.id };
    });
  }
}
