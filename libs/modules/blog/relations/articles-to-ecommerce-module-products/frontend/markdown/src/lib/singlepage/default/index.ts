import type { IContentRelationVariant } from "@sps/shared-frontend-api";

export { render } from "./Markdown";

const product = {
  parent: "blog/models/article",
  parentKey: "articleId",
  childKey: "ecommerceModuleProductId",
  source: "ecommerce/models/product",
  parentView: "related-products",
  view: "card",
} satisfies IContentRelationVariant;

export const policy = product;
