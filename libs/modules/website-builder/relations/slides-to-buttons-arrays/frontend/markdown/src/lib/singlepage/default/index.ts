import type { IContentRelationVariant } from "@sps/shared-frontend-api";

export { render } from "./Markdown";

export const policy = {
  parent: "website-builder/models/slide",
  parentKey: "slideId",
  childKey: "buttonsArrayId",
  source: "website-builder/models/buttons-array",
} satisfies IContentRelationVariant;
