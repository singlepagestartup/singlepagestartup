import type { IContentRelation } from "@sps/shared-backend-api";
import { api } from "@sps/blog/relations/categories-to-articles/sdk/server";

export const content = {
  api,
  variants: {
    default: {
      parent: "blog/models/category",
      parentKey: "categoryId",
      childKey: "articleId",
      source: "blog/models/article",
      view: "card",
    },
  },
} satisfies IContentRelation;
