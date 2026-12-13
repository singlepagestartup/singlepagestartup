import type { IContentRelationVariant } from "@sps/shared-frontend-api";

export { render } from "./Markdown";

export const policy = {
  parent: "website-builder/models/slider",
  parentKey: "sliderId",
  childKey: "slideId",
  source: "website-builder/models/slide",
} satisfies IContentRelationVariant;
