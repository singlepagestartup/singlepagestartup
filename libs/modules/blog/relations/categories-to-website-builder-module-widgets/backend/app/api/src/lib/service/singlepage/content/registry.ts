import type { IContentRelation } from "@sps/shared-backend-api";
import { api } from "@sps/blog/relations/categories-to-website-builder-module-widgets/sdk/server";

export const content = {
  api,
  variants: {
    default: {
      parent: "blog/models/category",
      parentKey: "categoryId",
      childKey: "websiteBuilderModuleWidgetId",
      source: "website-builder/models/widget",
    },
  },
} satisfies IContentRelation;
