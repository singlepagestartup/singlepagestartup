import type { IContentRelationVariant } from "@sps/shared-frontend-api";

export { render } from "./Markdown";

export const policy = {
  parent: "rbac/models/widget",
  parentKey: "widgetId",
  parentVariants: ["subject-me-crm-module-form-request-create"],
  childKey: "crmModuleWidgetId",
  source: "crm/models/widget",
} satisfies IContentRelationVariant;
