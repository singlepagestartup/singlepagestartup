import type { IContentRelation } from "@sps/shared-backend-api";
import { api } from "@sps/social/relations/profiles-to-ecommerce-module-products/sdk/server";

export const content = {
  api,
  variants: {
    default: {
      parent: "social/models/profile",
      parentKey: "profileId",
      view: "card",
      childKey: "ecommerceModuleProductId",
      source: "ecommerce/models/product",
    },
  },
} satisfies IContentRelation;
