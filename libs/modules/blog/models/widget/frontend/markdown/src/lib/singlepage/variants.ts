import type { IContentModel } from "@sps/shared-frontend-api";
import { api } from "@sps/blog/models/widget/sdk/server";
import {
  policy as policyArticleFeedDefault,
  render as renderArticleFeedDefault,
} from "./article-feed-default";
import {
  policy as policyArticleFindGrid,
  render as renderArticleFindGrid,
} from "./article-find-grid";
import {
  policy as policyArticleFindGuides,
  render as renderArticleFindGuides,
} from "./article-find-guides";
import {
  policy as policyArticleListDefault,
  render as renderArticleListDefault,
} from "./article-list-default";
import {
  policy as policyArticleOverviewDefault,
  render as renderArticleOverviewDefault,
} from "./article-overview-default";
import {
  policy as policyArticleOverviewEcommerceModuleProductListCardDefault,
  render as renderArticleOverviewEcommerceModuleProductListCardDefault,
} from "./article-overview-ecommerce-module-product-list-card-default";
import {
  policy as policyArticleOverviewEcommerceModuleProductListDefault,
  render as renderArticleOverviewEcommerceModuleProductListDefault,
} from "./article-overview-ecommerce-module-product-list-default";
import {
  policy as policyArticleOverviewLinked,
  render as renderArticleOverviewLinked,
} from "./article-overview-linked";
import {
  policy as policyCategoryListDefault,
  render as renderCategoryListDefault,
} from "./category-list-default";
import {
  policy as policyCategoryOverviewDefault,
  render as renderCategoryOverviewDefault,
} from "./category-overview-default";
import { render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";
import { render as renderArticleOverviewWithPrivateContentDefault } from "./article-overview-with-private-content-default";
import { render as renderCategoryListButtonDefault } from "./category-list-button-default";

export const content = {
  api,
  variants: {
    "article-feed-default": policyArticleFeedDefault,
    "article-find-grid": policyArticleFindGrid,
    "article-find-guides": policyArticleFindGuides,
    "article-list-default": policyArticleListDefault,
    "article-overview-default": policyArticleOverviewDefault,
    "article-overview-ecommerce-module-product-list-card-default":
      policyArticleOverviewEcommerceModuleProductListCardDefault,
    "article-overview-ecommerce-module-product-list-default":
      policyArticleOverviewEcommerceModuleProductListDefault,
    "article-overview-linked": policyArticleOverviewLinked,
    "category-list-default": policyCategoryListDefault,
    "category-overview-default": policyCategoryOverviewDefault,
  },
  renderers: {
    "article-feed-default": renderArticleFeedDefault,
    "article-find-grid": renderArticleFindGrid,
    "article-find-guides": renderArticleFindGuides,
    "article-list-default": renderArticleListDefault,
    "article-overview-default": renderArticleOverviewDefault,
    "article-overview-ecommerce-module-product-list-card-default":
      renderArticleOverviewEcommerceModuleProductListCardDefault,
    "article-overview-ecommerce-module-product-list-default":
      renderArticleOverviewEcommerceModuleProductListDefault,
    "article-overview-linked": renderArticleOverviewLinked,
    "category-list-default": renderCategoryListDefault,
    "category-overview-default": renderCategoryOverviewDefault,
    default: renderDefault,
    hidden: renderHidden,
    "article-overview-with-private-content-default":
      renderArticleOverviewWithPrivateContentDefault,
    "category-list-button-default": renderCategoryListButtonDefault,
  },
} satisfies IContentModel;
