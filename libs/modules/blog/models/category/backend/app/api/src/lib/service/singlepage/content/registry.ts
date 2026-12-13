import type { IContentModel } from "@sps/shared-backend-api";
import { api } from "@sps/blog/models/category/sdk/server";

export const content = {
  api,
  requireExactRead: true,
  routeSource: "blog.categories",
  variants: {
    default: {
      fields: { title: 1, paragraphs: ["subtitle", "description"] },
      card: {
        title: 3,
        paragraphs: ["subtitle"],
        link: { path: "/blog/categories" },
      },
    },
  },
} satisfies IContentModel;
