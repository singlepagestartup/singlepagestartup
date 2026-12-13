import type { IContentRelationVariant } from "@sps/shared-frontend-api";

export { render } from "./Markdown";

export const policy = {
  parent: "crm/models/form",
  parentKey: "formId",
  childKey: "stepId",
  source: "crm/models/step",
} satisfies IContentRelationVariant;
