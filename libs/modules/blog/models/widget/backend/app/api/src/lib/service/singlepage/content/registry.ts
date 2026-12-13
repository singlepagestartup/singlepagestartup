import type { IContentModel } from "@sps/shared-backend-api";
import { api } from "@sps/blog/models/widget/sdk/server";
import { api as articleApi } from "@sps/blog/models/article/sdk/server";

const list = {
  fields: { title: 2, paragraphs: ["subtitle", "description"] },
} as const;

export const content = {
  api,
  variants: {
    "article-feed-default": {
      ...list,
      async children(context) {
        const variants = ["default", "card", "overview-default"];
        const entries = await context.find(articleApi.find, {
          module: "blog",
          variants,
          limit: 6,
          params: {
            filters: {
              and: [{ column: "variant", method: "inArray", value: variants }],
            },
            orderBy: {
              and: [
                { column: "createdAt", method: "desc" },
                { column: "id", method: "asc" },
              ],
            },
          },
        });
        return entries.map(({ id }) => ({
          source: "blog/models/article",
          id,
          view: "card",
        }));
      },
    },
    "article-find-grid": list,
    "article-find-guides": list,
    "article-list-default": list,
    "article-overview-default": { routeChild: "blog/models/article" },
    "article-overview-ecommerce-module-product-list-card-default": {
      routeChild: "blog/models/article",
      routeChildView: "related-products",
    },
    "article-overview-linked": {},
    "category-list-default": list,
    "category-overview-default": { routeChild: "blog/models/category" },
  },
} satisfies IContentModel;
