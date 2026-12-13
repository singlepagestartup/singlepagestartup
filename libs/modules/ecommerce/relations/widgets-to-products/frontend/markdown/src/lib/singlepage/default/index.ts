import type { IContentRelationVariant } from "@sps/shared-frontend-api";

export { render } from "./Markdown";

export const policy = {
  parent: "ecommerce/models/widget",
  parentKey: "widgetId",
  parentVariants: ["product-list-default"],
  parentView: "all",
  view: "card",
  childKey: "productId",
  source: "ecommerce/models/product",
} satisfies IContentRelationVariant;
