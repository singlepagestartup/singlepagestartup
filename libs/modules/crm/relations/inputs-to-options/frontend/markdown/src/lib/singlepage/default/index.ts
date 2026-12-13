import type { IContentRelationVariant } from "@sps/shared-frontend-api";

export { render } from "./Markdown";

export const policy = {
  parent: "crm/models/input",
  parentKey: "inputId",
  parentVariants: ["select-option-default"],
  childKey: "optionId",
  source: "crm/models/option",
} satisfies IContentRelationVariant;
