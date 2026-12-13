import type { IContentRelationVariant } from "@sps/shared-frontend-api";

export { render } from "./Markdown";

export const policy = {
  parent: "website-builder/models/widget",
  parentKey: "widgetId",
  childKey: "featureId",
  source: "website-builder/models/feature",
} satisfies IContentRelationVariant;
