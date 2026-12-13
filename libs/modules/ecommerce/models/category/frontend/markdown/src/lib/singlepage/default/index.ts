import type { IContentModelVariant } from "@sps/shared-frontend-api";
import { storefrontCategoryPath } from "@sps/ecommerce/models/category/sdk/model";

export { render } from "./Markdown";

const link = { path: storefrontCategoryPath, titleFallbackField: "slug" };

export const policy = {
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
} satisfies IContentModelVariant;
