import type { IContentModel } from "@sps/shared-backend-api";
import { api } from "@sps/rbac/models/widget/sdk/server";
import { productDetails } from "./product-details";
import { serviceDetail, serviceList } from "./service-offers";
import { walletTopups } from "./wallet-topups";

const presentation = { requiresChild: "website-builder/models/widget" };

export const content = {
  api,
  variants: {
    "subject-me-crm-module-form-request-create": presentation,
    "subject-me-ecommerce-module-token-find": {
      ...presentation,
      children: walletTopups,
    },
    "subject-me-ecommerce-module-product-list-default": presentation,
    "subject-me-ecommerce-module-product-overview-default": {
      ...presentation,
      routeChild: "ecommerce/models/product",
      children: productDetails,
    },
    "subject-me-ecommerce-module-category-overview-default": {
      ...presentation,
      routeChild: "ecommerce/models/category",
    },
    "subject-ecommerce-module-service-list-default": {
      ...presentation,
      children: serviceList,
    },
    "subject-ecommerce-module-service-detail-default": {
      ...presentation,
      children: serviceDetail,
    },
  },
} satisfies IContentModel;
