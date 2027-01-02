import { groupBy, linkedProductIds } from "./utils";
import type { IArticleAccessProductsInput } from "@sps/rbac/models/subject/sdk/model";
import type { Service as AuthorArticles, IArticleScope } from "./index";
export class Service {
  constructor(protected readonly articles: AuthorArticles) {}
  async execute(scope: IArticleScope, input: IArticleAccessProductsInput) {
    return this.articles.withArticleLock(scope, async () => {
      const article = await this.articles.managedArticle(scope);
      const previous = await this.articles.accessProducts(article.id);
      const desired = [...input.productIds].sort();
      const before = linkedProductIds(previous);
      const roles = await this.articles.requireRoles(
        scope,
        desired,
        desired.filter((id) => !before.includes(id)),
      );
      const readPermissions = this.articles.readPermissions;
      const state = await readPermissions.current(scope, article);
      const groups = groupBy(previous, (link) => link.ecommerceModuleProductId);
      for (const [productId, links] of groups) {
        for (const link of roles.has(productId) ? links.slice(1) : links) {
          await this.articles.blog.articlesToEcommerceModuleProducts.delete({
            id: link.id,
          });
        }
      }
      for (const productId of roles.keys()) {
        if (!groups.has(productId))
          await this.articles.attachProduct(article.id, productId);
      }
      return readPermissions.apply(scope, article, state);
    });
  }
}
