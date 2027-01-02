import { publicationMaterialFileIds } from "@sps/website-builder/models/widget/sdk/model";
import { linkedProductIds } from "./utils";
import type { Service as Publications, IDeleteArticleScope } from "./index";
export class Service {
  constructor(protected readonly publications: Publications) {}
  execute(scope: IDeleteArticleScope) {
    return this.publications.withArticleLock(scope, async () => {
      const article = await this.publications.managedArticle(scope);
      const [placements, files, access] = await Promise.all([
        this.publications.managedPlacements(article.id),
        this.publications.files(scope.subjectId, article.id, scope.cascade),
        this.publications.accessProducts(article.id),
      ]);
      if (scope.cascade) {
        await this.publications.assertOwnedWidgets(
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
            await this.publications.subject.modules.websiteBuilder.widget.publicationMaterial(
              row.websiteBuilderModuleWidgetId,
            );
          if (material)
            for (const id of publicationMaterialFileIds(material)) {
              usedFiles.add(id);
              if (row.variant === "default") openFiles.add(id);
            }
        }
      }
      if (restricted.length || files.length) {
        await this.publications.existingRoles(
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
            await this.publications.subject.publicationGrants.synchronizeWidget(
              row,
              false,
              article.id,
            );
        }
      }
      await this.publications.blog.article.delete(
        scope.cascade ? { id: article.id, cascade: true } : { id: article.id },
      );
      return { id: article.id };
    });
  }
}
