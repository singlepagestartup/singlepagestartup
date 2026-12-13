import type { IContentRelationVariant } from "@sps/shared-frontend-api";

export { render } from "./Markdown";

export const policy = {
  parent: "blog/models/article",
  parentKey: "articleId",
  childKey: "websiteBuilderModuleWidgetId",
  source: "website-builder/models/widget",
} satisfies IContentRelationVariant;
