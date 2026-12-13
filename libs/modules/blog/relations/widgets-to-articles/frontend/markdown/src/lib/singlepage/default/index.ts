import type { IContentRelationVariant } from "@sps/shared-frontend-api";

export { render } from "./Markdown";

export const policy = [
  {
    parent: "blog/models/widget",
    parentKey: "widgetId",
    parentVariants: ["article-overview-linked"],
    childKey: "articleId",
    source: "blog/models/article",
  },
  {
    parent: "blog/models/widget",
    parentKey: "widgetId",
    parentVariants: ["article-find-grid", "article-list-default"],
    childKey: "articleId",
    source: "blog/models/article",
    view: "card",
  },
  {
    parent: "blog/models/widget",
    parentKey: "widgetId",
    parentVariants: ["article-find-guides"],
    childKey: "articleId",
    source: "blog/models/article",
    view: "guide-card",
  },
] satisfies readonly IContentRelationVariant[];
