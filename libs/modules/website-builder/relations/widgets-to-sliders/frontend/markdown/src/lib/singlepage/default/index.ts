import type { IContentRelationVariant } from "@sps/shared-frontend-api";

export { render } from "./Markdown";

export const policy = {
  parent: "website-builder/models/widget",
  parentKey: "widgetId",
  childKey: "sliderId",
  source: "website-builder/models/slider",
  parentVariants: ["default", "content-collection", "content-default"],
} satisfies IContentRelationVariant;
