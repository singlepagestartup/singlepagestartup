import type { IContentRelation } from "@sps/shared-backend-api";
import { api } from "@sps/rbac/relations/widgets-to-website-builder-module-widgets/sdk/server";

export const content = {
  api,
  variants: {
    default: {
      parent: "rbac/models/widget",
      parentKey: "widgetId",
      parentVariants: [
        "subject-me-crm-module-form-request-create",
        "subject-me-ecommerce-module-token-find",
        "subject-me-ecommerce-module-product-list-default",
        "subject-me-ecommerce-module-product-overview-default",
        "subject-me-ecommerce-module-category-overview-default",
        "subject-ecommerce-module-service-list-default",
        "subject-ecommerce-module-service-detail-default",
      ],
      childKey: "websiteBuilderModuleWidgetId",
      source: "website-builder/models/widget",
    },
  },
} satisfies IContentRelation;
