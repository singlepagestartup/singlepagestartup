import type { IContentRelationVariant } from "@sps/shared-frontend-api";

export { render } from "./Markdown";

export const policy = {
  parent: "ecommerce/models/widget",
  parentKey: "widgetId",
  parentVariants: ["category-list-default"],
  view: "card",
  childKey: "categoryId",
  source: "ecommerce/models/category",
} satisfies IContentRelationVariant;
