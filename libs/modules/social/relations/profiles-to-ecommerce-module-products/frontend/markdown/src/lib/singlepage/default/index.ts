import type { IContentRelationVariant } from "@sps/shared-frontend-api";

export { render } from "./Markdown";

export const policy = {
  parent: "social/models/profile",
  parentKey: "profileId",
  view: "card",
  optionalGuestAccess: true,
  childKey: "ecommerceModuleProductId",
  source: "ecommerce/models/product",
} satisfies IContentRelationVariant;
