import type { IContentRelation } from "@sps/shared-backend-api";
import { api } from "@sps/ecommerce/relations/categories-to-website-builder-module-widgets/sdk/server";

export const content = {
  api,
  variants: {
    default: {
      parent: "ecommerce/models/category",
      parentKey: "categoryId",
      parentView: "card",
      childKey: "websiteBuilderModuleWidgetId",
      source: "website-builder/models/widget",
    },
    overview: {
      parent: "ecommerce/models/category",
      parentKey: "categoryId",
      childKey: "websiteBuilderModuleWidgetId",
      source: "website-builder/models/widget",
    },
  },
} satisfies IContentRelation;
