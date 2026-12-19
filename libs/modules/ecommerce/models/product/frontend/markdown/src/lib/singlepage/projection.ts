import { storefrontProductPath } from "@sps/ecommerce/models/product/sdk/model";

export const card = {
  link: { path: storefrontProductPath, titleFallbackField: "slug" },
  paragraphs: ["shortDescription", "priceLines"],
} as const;

export const fields = {
  title: 1,
  titleFallbackField: "slug",
  paragraphs: ["shortDescription", "description", "priceLines", "attributes"],
} as const;
