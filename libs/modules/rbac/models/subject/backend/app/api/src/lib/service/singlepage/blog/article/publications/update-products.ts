import { groupBy, linkedProductIds } from "./utils";
import type { IPublicationProductsInput } from "@sps/rbac/models/subject/sdk/model";
import type { Service as Publications, IArticleScope } from "./index";
export class Service {
  constructor(protected readonly publications: Publications) {}
  async execute(scope: IArticleScope, input: IPublicationProductsInput) {
    return this.publications.withArticleLock(scope, async () => {
      const article = await this.publications.managedArticle(scope);
      const previous = await this.publications.accessProducts(article.id);
      const desired = [...input.productIds].sort();
      const before = linkedProductIds(previous);
      const roles = await this.publications.requireRoles(
        scope,
        desired,
        desired.filter((id) => !before.includes(id)),
      );
      const audience = this.publications.audience;
      const state = await audience.current(scope, article);
      const groups = groupBy(previous, (link) => link.ecommerceModuleProductId);
      for (const [productId, links] of groups) {
        for (const link of roles.has(productId) ? links.slice(1) : links) {
          await this.publications.blog.articlesToEcommerceModuleProducts.delete(
            { id: link.id },
          );
        }
      }
      for (const productId of roles.keys()) {
        if (!groups.has(productId))
          await this.publications.attachProduct(article.id, productId);
      }
      return audience.apply(scope, article, state);
    });
  }
}
