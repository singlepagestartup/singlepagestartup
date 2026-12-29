import { linkedProductIds } from "./utils";
import type { Service as Publications, IDeleteArticleScope } from "./index";
export class Service {
  constructor(protected readonly publications: Publications) {}
  execute(scope: IDeleteArticleScope) {
    return this.publications.withArticleLock(scope, async () => {
      const article = await this.publications.managedArticle(scope);
      const [placements, files, access] = await Promise.all([
        this.publications.blog.articlesToWebsiteBuilderModuleWidgets.privatePlacements(
          article.id,
        ),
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
      if (placements.length || files.length) {
        await this.publications.existingRoles(
          scope.subjectId,
          article.variant === "hidden" ? [] : linkedProductIds(access),
          placements,
          files.map(({ placement }) => placement.id),
        );
      }

      // The article and placement lifecycle hooks reconcile grants in this transaction.
      await this.publications.blog.article.delete(
        scope.cascade ? { id: article.id, cascade: true } : { id: article.id },
      );
      return { id: article.id };
    });
  }
}
