import type { IContentModel } from "@sps/shared-backend-api";
import { api } from "@sps/blog/models/article/sdk/server";

const article = {
  fields: { title: 1, paragraphs: ["subtitle", "description"] },
  card: {
    title: 3,
    paragraphs: ["subtitle"],
    link: { path: "/blog/articles" },
  },
  views: { "related-products": {} },
} as const;

export const content = {
  api,
  requireExactRead: true,
  routeSource: "blog.articles",
  variants: {
    default: article,
    card: article,
    "overview-default": article,
  },
} satisfies IContentModel;
