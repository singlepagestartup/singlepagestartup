import type { IContentRelationVariant } from "@sps/shared-frontend-api";

export { render } from "./Markdown";

export const policy = {
  parent: "blog/models/widget",
  parentKey: "widgetId",
  childKey: "categoryId",
  source: "blog/models/category",
  parentVariants: ["category-list-default"],
  view: "card",
} satisfies IContentRelationVariant;
