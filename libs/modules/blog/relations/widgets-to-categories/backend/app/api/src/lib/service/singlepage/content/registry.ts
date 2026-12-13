import type { IContentRelation } from "@sps/shared-backend-api";
import { api } from "@sps/blog/relations/widgets-to-categories/sdk/server";

export const content = {
  api,
  variants: {
    default: {
      parent: "blog/models/widget",
      parentKey: "widgetId",
      childKey: "categoryId",
      source: "blog/models/category",
      parentVariants: ["category-list-default"],
      view: "card",
    },
  },
} satisfies IContentRelation;
