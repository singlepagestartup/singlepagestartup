import type { IContentRelationVariant } from "@sps/shared-frontend-api";

export { render } from "./Markdown";

export const policy = {
  parent: "social/models/widget",
  parentKey: "widgetId",
  parentVariants: ["author-list-default", "author-overview-default"],
  childKey: "websiteBuilderModuleWidgetId",
  source: "website-builder/models/widget",
} satisfies IContentRelationVariant;
