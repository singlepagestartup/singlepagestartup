import type { IContentRelationVariant } from "@sps/shared-frontend-api";

export { render } from "./Markdown";

export const policy = {
  parent: "crm/models/step",
  parentKey: "stepId",
  childKey: "inputId",
  source: "crm/models/input",
} satisfies IContentRelationVariant;
