import type { IContentRelationVariant } from "@sps/shared-frontend-api";

export { render } from "./Markdown";

export const policy = {
  parent: "blog/models/category",
  parentKey: "categoryId",
  childKey: "articleId",
  source: "blog/models/article",
  view: "card",
} satisfies IContentRelationVariant;
