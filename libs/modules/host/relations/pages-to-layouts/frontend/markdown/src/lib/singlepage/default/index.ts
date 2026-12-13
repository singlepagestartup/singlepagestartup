import type { IContentRelationVariant } from "@sps/shared-frontend-api";

export { render } from "./Markdown";

export const policy = {
  parent: "host/models/page",
  parentKey: "pageId",
  childKey: "layoutId",
  source: "host/models/layout",
  scope: "chrome",
} satisfies IContentRelationVariant;
