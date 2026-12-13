import { storefrontStorePath } from "@sps/ecommerce/models/store/sdk/model";

export const storefront = {
  fields: { title: 1, titleFallbackField: "slug" },
  card: {
    link: { path: storefrontStorePath, titleFallbackField: "slug" },
    paragraphs: ["description"],
  },
} as const;
