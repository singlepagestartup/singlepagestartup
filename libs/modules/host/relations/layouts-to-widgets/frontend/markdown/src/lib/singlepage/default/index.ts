import type { IContentRelationVariant } from "@sps/shared-frontend-api";

export { render } from "./Markdown";

export const policy = {
  parent: "host/models/layout",
  parentKey: "layoutId",
  childKey: "widgetId",
  source: "host/models/widget",
} satisfies IContentRelationVariant;
