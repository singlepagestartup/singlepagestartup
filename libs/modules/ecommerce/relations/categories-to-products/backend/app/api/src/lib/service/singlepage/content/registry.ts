import type { IContentRelation } from "@sps/shared-backend-api";
import { api } from "@sps/ecommerce/relations/categories-to-products/sdk/server";

export const content = {
  api,
  variants: {
    default: {
      parent: "ecommerce/models/category",
      parentKey: "categoryId",
      view: "card",
      childKey: "productId",
      source: "ecommerce/models/product",
    },
  },
} satisfies IContentRelation;
