import type { IContentRelationVariant } from "@sps/shared-frontend-api";

export { render } from "./Markdown";

export const policy = {
  parent: "crm/models/widget",
  parentKey: "widgetId",
  parentVariants: ["form-list-default"],
  childKey: "formId",
  source: "crm/models/form",
} satisfies IContentRelationVariant;
