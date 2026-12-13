import type { IContentRelationVariant } from "@sps/shared-frontend-api";

export { render } from "./Markdown";

export const policy = {
  parent: "rbac/models/widget",
  parentKey: "widgetId",
  parentVariants: ["subject-me-ecommerce-module-product-list-default"],
  childKey: "ecommerceModuleWidgetId",
  source: "ecommerce/models/widget",
  view: "card",
} satisfies IContentRelationVariant;
