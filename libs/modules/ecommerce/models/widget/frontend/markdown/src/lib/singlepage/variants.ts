import type { IContentModel } from "@sps/shared-frontend-api";
import { api } from "@sps/ecommerce/models/widget/sdk/server";
import {
  policy as policyProductListDefault,
  render as renderProductListDefault,
} from "./product-list-default";
import {
  policy as policyProductOverviewDefault,
  render as renderProductOverviewDefault,
} from "./product-overview-default";
import {
  policy as policyCategoryListDefault,
  render as renderCategoryListDefault,
} from "./category-list-default";
import {
  policy as policyCategoryOverviewDefault,
  render as renderCategoryOverviewDefault,
} from "./category-overview-default";
import {
  policy as policyStoreListDefault,
  render as renderStoreListDefault,
} from "./store-list-default";
import {
  policy as policyStoreHeaderDefault,
  render as renderStoreHeaderDefault,
} from "./store-header-default";
import {
  policy as policyStoreOverviewDefault,
  render as renderStoreOverviewDefault,
} from "./store-overview-default";
import { render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";
import { render as renderOrderListDefault } from "./order-list-default";

export const content = {
  api,
  variants: {
    "product-list-default": policyProductListDefault,
    "product-overview-default": policyProductOverviewDefault,
    "category-list-default": policyCategoryListDefault,
    "category-overview-default": policyCategoryOverviewDefault,
    "store-list-default": policyStoreListDefault,
    "store-header-default": policyStoreHeaderDefault,
    "store-overview-default": policyStoreOverviewDefault,
  },
  renderers: {
    "product-list-default": renderProductListDefault,
    "product-overview-default": renderProductOverviewDefault,
    "category-list-default": renderCategoryListDefault,
    "category-overview-default": renderCategoryOverviewDefault,
    "store-list-default": renderStoreListDefault,
    "store-header-default": renderStoreHeaderDefault,
    "store-overview-default": renderStoreOverviewDefault,
    default: renderDefault,
    hidden: renderHidden,
    "order-list-default": renderOrderListDefault,
  },
} satisfies IContentModel;
