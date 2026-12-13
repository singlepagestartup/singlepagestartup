import type { IContentRelation } from "@sps/shared-backend-api";
import { api } from "@sps/ecommerce/relations/widgets-to-products/sdk/server";

export const content = {
  api,
  variants: {
    default: {
      parent: "ecommerce/models/widget",
      parentKey: "widgetId",
      parentVariants: ["product-list-default"],
      parentView: "all",
      view: "card",
      childKey: "productId",
      source: "ecommerce/models/product",
    },
  },
} satisfies IContentRelation;
