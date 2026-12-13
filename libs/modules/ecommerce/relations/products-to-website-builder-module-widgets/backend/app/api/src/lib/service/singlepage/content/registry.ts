import type { IContentRelation } from "@sps/shared-backend-api";
import { api } from "@sps/ecommerce/relations/products-to-website-builder-module-widgets/sdk/server";

export const content = {
  api,
  variants: {
    default: {
      parent: "ecommerce/models/product",
      parentKey: "productId",
      childKey: "websiteBuilderModuleWidgetId",
      source: "website-builder/models/widget",
    },
  },
} satisfies IContentRelation;
