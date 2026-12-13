import type { IContentRelationVariant } from "@sps/shared-frontend-api";

export { render } from "./Markdown";

export const policy = {
  parent: "blog/models/category",
  parentKey: "categoryId",
  childKey: "websiteBuilderModuleWidgetId",
  source: "website-builder/models/widget",
} satisfies IContentRelationVariant;
