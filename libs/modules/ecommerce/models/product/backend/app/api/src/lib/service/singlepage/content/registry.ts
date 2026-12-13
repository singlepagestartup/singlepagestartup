import type { IContentModel } from "@sps/shared-backend-api";
import { storefrontProductPath } from "@sps/ecommerce/models/product/sdk/model";
import { api } from "@sps/ecommerce/models/product/sdk/server";
import { publishAttributes } from "./attributes";

const card = {
  link: { path: storefrontProductPath, titleFallbackField: "slug" },
  paragraphs: ["shortDescription"],
} as const;

const fields = {
  title: 1,
  titleFallbackField: "slug",
  paragraphs: ["shortDescription", "description", "attributes"],
} as const;

export const content = {
  api,
  requireExactRead: true,
  routeSource: "ecommerce.products",
  variants: {
    default: {
      fields,
      card,
      project: publishAttributes,
    },
    sold: {
      fields: {
        ...fields,
        status: { en: "Sold", ru: "Продано" },
      },
      card: { ...card, status: { en: "Sold", ru: "Продано" } },
      project: publishAttributes,
    },
  },
} satisfies IContentModel;
