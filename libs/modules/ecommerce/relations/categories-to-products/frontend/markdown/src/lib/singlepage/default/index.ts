import type { IContentRelationVariant } from "@sps/shared-frontend-api";

export { render } from "./Markdown";

export const policy = {
  parent: "ecommerce/models/category",
  parentKey: "categoryId",
  view: "card",
  childKey: "productId",
  source: "ecommerce/models/product",
} satisfies IContentRelationVariant;
