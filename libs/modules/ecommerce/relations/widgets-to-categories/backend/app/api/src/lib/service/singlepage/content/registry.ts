import type { IContentRelation } from "@sps/shared-backend-api";
import { api } from "@sps/ecommerce/relations/widgets-to-categories/sdk/server";

export const content = {
  api,
  variants: {
    default: {
      parent: "ecommerce/models/widget",
      parentKey: "widgetId",
      parentVariants: ["category-list-default"],
      view: "card",
      childKey: "categoryId",
      source: "ecommerce/models/category",
    },
  },
} satisfies IContentRelation;
