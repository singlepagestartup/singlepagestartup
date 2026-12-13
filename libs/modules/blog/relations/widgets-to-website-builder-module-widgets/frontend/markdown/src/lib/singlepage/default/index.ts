import type { IContentRelationVariant } from "@sps/shared-frontend-api";

export { render } from "./Markdown";

export const policy = {
  parent: "blog/models/widget",
  parentKey: "widgetId",
  childKey: "websiteBuilderModuleWidgetId",
  source: "website-builder/models/widget",
  parentVariants: [
    "article-feed-default",
    "article-find-grid",
    "article-find-guides",
    "article-list-default",
    "article-overview-ecommerce-module-product-list-card-default",
  ],
} satisfies IContentRelationVariant;
