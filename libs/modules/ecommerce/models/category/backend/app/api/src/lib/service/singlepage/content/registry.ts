import type { IContentModel } from "@sps/shared-backend-api";
import { storefrontCategoryPath } from "@sps/ecommerce/models/category/sdk/model";
import { api } from "@sps/ecommerce/models/category/sdk/server";

const link = { path: storefrontCategoryPath, titleFallbackField: "slug" };

export const content = {
  api,
  requireExactRead: true,
  routeSource: "ecommerce.categories",
  variants: {
    default: {
      fields: {
        title: 1,
        titleFallbackField: "slug",
        paragraphs: ["subtitle", "description"],
      },
      card: {
        link,
        paragraphs: ["subtitle"],
      },
      link: { link },
    },
  },
} satisfies IContentModel;
