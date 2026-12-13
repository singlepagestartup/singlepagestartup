import type { IContentRelation } from "@sps/shared-backend-api";
import { api } from "@sps/blog/relations/articles-to-ecommerce-module-products/sdk/server";

export const content = {
  api,
  variants: {
    default: {
      parent: "blog/models/article",
      parentKey: "articleId",
      childKey: "ecommerceModuleProductId",
      source: "ecommerce/models/product",
      parentView: "related-products",
      view: "card",
    },
  },
} satisfies IContentRelation;
