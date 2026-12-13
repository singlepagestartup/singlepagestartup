import type { IContentRelationVariant } from "@sps/shared-frontend-api";

export { render } from "./Markdown";

export const policy = {
  parent: "website-builder/models/buttons-array",
  parentKey: "buttonsArrayId",
  childKey: "buttonId",
  source: "website-builder/models/button",
} satisfies IContentRelationVariant;
