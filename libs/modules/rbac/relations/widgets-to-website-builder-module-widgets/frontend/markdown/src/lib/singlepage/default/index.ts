import type { IContentRelationVariant } from "@sps/shared-frontend-api";

export { render } from "./Markdown";

export const policy = {
  parent: "rbac/models/widget",
  parentKey: "widgetId",
  parentVariants: [
    "subject-me-crm-module-form-request-create",
    "subject-me-ecommerce-module-deposit-find",
    "subject-me-ecommerce-module-product-list-default",
    "subject-me-ecommerce-module-product-overview-default",
    "subject-me-ecommerce-module-category-overview-default",
    "subject-ecommerce-module-service-list-default",
    "subject-ecommerce-module-service-detail-default",
    "subject-ecommerce-module-service-consultant-default",
  ],
  childKey: "websiteBuilderModuleWidgetId",
  source: "website-builder/models/widget",
} satisfies IContentRelationVariant;
