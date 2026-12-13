import type { IContentModel } from "@sps/shared-backend-api";
import { storefrontStores } from "@sps/ecommerce/models/store/backend/app/api/src/lib/service/singlepage/content/registry";
import { api } from "@sps/ecommerce/models/widget/sdk/server";

export const content = {
  api,
  variants: {
    "product-list-default": {
      fields: { title: 2, paragraphs: ["description"] },
      card: {},
    },
    "product-overview-default": {
      fields: { title: 2, paragraphs: ["description"] },
      routeChild: "ecommerce/models/product",
    },
    "category-list-default": {
      fields: { title: 2, paragraphs: ["description"] },
    },
    "category-overview-default": {
      fields: { title: 2, paragraphs: ["description"] },
      routeChild: "ecommerce/models/category",
    },
    "store-list-default": {
      fields: { title: 2, paragraphs: ["description"] },
      children: storefrontStores,
    },
    "store-header-default": { routeChild: "ecommerce/models/store" },
    "store-overview-default": {
      fields: { title: 2, paragraphs: ["description"] },
      routeChild: "ecommerce/models/store",
    },
  },
} satisfies IContentModel;
