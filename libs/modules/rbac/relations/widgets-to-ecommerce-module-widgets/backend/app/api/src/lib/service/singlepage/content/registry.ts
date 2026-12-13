import type { IContentRelation } from "@sps/shared-backend-api";
import { api } from "@sps/rbac/relations/widgets-to-ecommerce-module-widgets/sdk/server";

export const content = {
  api,
  variants: {
    default: {
      parent: "rbac/models/widget",
      parentKey: "widgetId",
      parentVariants: ["subject-me-ecommerce-module-product-list-default"],
      childKey: "ecommerceModuleWidgetId",
      source: "ecommerce/models/widget",
      view: "card",
    },
  },
} satisfies IContentRelation;
