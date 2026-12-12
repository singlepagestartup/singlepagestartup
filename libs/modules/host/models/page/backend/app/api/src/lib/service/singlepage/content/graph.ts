import { api as pagesToWidgetsApi } from "@sps/host/relations/pages-to-widgets/sdk/server";
import { api as hostWidgetApi } from "@sps/host/models/widget/sdk/server";
import { api as widgetsToExternalWidgetsApi } from "@sps/host/relations/widgets-to-external-widgets/sdk/server";
import { api as websiteBuilderWidgetApi } from "@sps/website-builder/models/widget/sdk/server";
import { api as widgetsToFeaturesApi } from "@sps/website-builder/relations/widgets-to-features/sdk/server";
import { api as featureApi } from "@sps/website-builder/models/feature/sdk/server";
import { api as widgetsToButtonsArraysApi } from "@sps/website-builder/relations/widgets-to-buttons-arrays/sdk/server";
import { api as featuresToButtonsArraysApi } from "@sps/website-builder/relations/features-to-buttons-arrays/sdk/server";
import { api as buttonsArrayApi } from "@sps/website-builder/models/buttons-array/sdk/server";
import { api as buttonsArraysToButtonsApi } from "@sps/website-builder/relations/buttons-arrays-to-buttons/sdk/server";
import { api as buttonApi } from "@sps/website-builder/models/button/sdk/server";
import { api as blogWidgetApi } from "@sps/blog/models/widget/sdk/server";
import { api as articleApi } from "@sps/blog/models/article/sdk/server";
import { api as blogCategoryApi } from "@sps/blog/models/category/sdk/server";
import { api as articlesToWebsiteBuilderWidgetsApi } from "@sps/blog/relations/articles-to-website-builder-module-widgets/sdk/server";
import { api as blogCategoriesToWebsiteBuilderWidgetsApi } from "@sps/blog/relations/categories-to-website-builder-module-widgets/sdk/server";
import { api as widgetsToArticlesApi } from "@sps/blog/relations/widgets-to-articles/sdk/server";
import { api as ecommerceWidgetApi } from "@sps/ecommerce/models/widget/sdk/server";
import { api as productApi } from "@sps/ecommerce/models/product/sdk/server";
import { api as productsToWebsiteBuilderWidgetsApi } from "@sps/ecommerce/relations/products-to-website-builder-module-widgets/sdk/server";
import type { IPageContentHeading } from "@sps/host/models/page/sdk/model";

export interface IContentRecord extends Record<string, unknown> {
  id: string;
  variant: string;
}

interface IContentSdk {
  find: (
    props?: Parameters<typeof hostWidgetApi.find>[0],
  ) => Promise<unknown[] | undefined>;
  findById?: (
    props: Parameters<typeof hostWidgetApi.findById>[0],
  ) => Promise<unknown>;
}

export interface IContentEdge {
  api: IContentSdk;
  parentKey: string;
  parentVariants?: readonly string[];
  childKey: string;
  variants: readonly string[];
  source: string | ((edge: IContentRecord) => string | undefined);
}

export interface IContentSource {
  api?: IContentSdk;
  requireExactRead?: boolean;
  variants: readonly string[];
  fields?: {
    variants?: readonly string[];
    title?:
      | IPageContentHeading["level"]
      | Readonly<Record<string, IPageContentHeading["level"]>>;
    paragraphs?: readonly ("shortDescription" | "subtitle" | "description")[];
    statuses?: Readonly<Record<string, Readonly<Record<string, string>>>>;
    action?: true;
  };
  edges?: readonly IContentEdge[];
  routeChildren?: Readonly<Record<string, string>>;
}

export interface IContentPolicy {
  sources: Readonly<Record<string, IContentSource>>;
  routeSources: Readonly<Record<string, string>>;
}

function externalSource(edge: IContentRecord): string | undefined {
  switch (edge.externalModule) {
    case "website-builder":
      return "websiteBuilderWidget";
    case "blog":
      return "blogWidget";
    case "ecommerce":
      return "ecommerceWidget";
    default:
      return undefined;
  }
}

/** Only the listed public placements and their named display fields are exported. */
export const contentPolicy: IContentPolicy = {
  routeSources: {
    "blog.articles": "article",
    "blog.categories": "blogCategory",
    "ecommerce.products": "product",
  },
  sources: {
    page: {
      variants: ["default"],
      edges: [
        {
          api: pagesToWidgetsApi,
          parentKey: "pageId",
          childKey: "widgetId",
          variants: ["default"],
          source: "hostWidget",
        },
      ],
    },
    hostWidget: {
      api: hostWidgetApi,
      variants: ["default"],
      edges: [
        {
          api: widgetsToExternalWidgetsApi,
          parentKey: "widgetId",
          childKey: "externalWidgetId",
          variants: ["default"],
          source: externalSource,
        },
      ],
    },
    websiteBuilderWidget: {
      api: websiteBuilderWidgetApi,
      variants: [
        "content-collection",
        "content-cta",
        "content-default",
        "content-definition-grid",
        "content-definition-grid-page",
        "content-faq",
        "content-feature-find-card",
        "content-feature-find-row",
        "content-feature-split",
        "content-feature-split-reverse",
        "content-hero",
        "content-offer",
        "content-page-header",
        "content-project-context",
        "content-rich",
        "content-service-detail",
        "content-service-list",
        "content-showcase",
        "content-steps",
      ],
      fields: {
        title: { "content-hero": 1 },
        paragraphs: ["subtitle", "description"],
      },
      edges: [
        {
          api: widgetsToFeaturesApi,
          parentKey: "widgetId",
          childKey: "featureId",
          variants: ["default"],
          source: "feature",
        },
        {
          api: widgetsToButtonsArraysApi,
          parentKey: "widgetId",
          childKey: "buttonsArrayId",
          variants: ["default", "additional", "extra"],
          source: "buttonsArray",
        },
      ],
    },
    feature: {
      api: featureApi,
      variants: [
        "card",
        "context-heading",
        "context-note",
        "context-project-heading",
        "context-result",
        "copy-request",
        "default",
        "definition-card",
        "definition-checklist",
        "definition-item",
        "demo-document",
        "demo-handoff",
        "demo-project",
        "document",
        "dropdown",
        "selectable",
        "step",
      ],
      fields: { title: 3, paragraphs: ["subtitle", "description"] },
      edges: [
        {
          api: featuresToButtonsArraysApi,
          parentKey: "featureId",
          childKey: "buttonsArrayId",
          variants: ["default"],
          source: "buttonsArray",
        },
      ],
    },
    buttonsArray: {
      api: buttonsArrayApi,
      variants: [
        "actions",
        "actions-full",
        "default",
        "navigation",
        "navigation-inline",
      ],
      edges: [
        {
          api: buttonsArraysToButtonsApi,
          parentKey: "buttonsArrayId",
          childKey: "buttonId",
          variants: ["default"],
          source: "button",
        },
      ],
    },
    button: {
      api: buttonApi,
      variants: [
        "action",
        "action-inverse",
        "action-outline-inverse",
        "default",
        "ghost",
        "link",
        "navigation",
        "navigation-inverse",
        "primary",
        "repository",
        "repository-link",
        "secondary",
        "text-action",
      ],
      fields: { action: true },
    },
    blogWidget: {
      api: blogWidgetApi,
      variants: [
        "article-feed-default",
        "article-find-grid",
        "article-find-guides",
        "article-list-default",
        "article-overview-default",
        "article-overview-linked",
        "category-list-default",
        "category-overview-default",
      ],
      fields: {
        variants: [
          "article-feed-default",
          "article-find-grid",
          "article-find-guides",
          "article-list-default",
          "category-list-default",
        ],
        title: 2,
        paragraphs: ["subtitle", "description"],
      },
      routeChildren: {
        "article-overview-default": "article",
        "category-overview-default": "blogCategory",
      },
      edges: [
        {
          api: widgetsToArticlesApi,
          parentKey: "widgetId",
          parentVariants: ["article-overview-linked"],
          childKey: "articleId",
          variants: ["default"],
          source: "article",
        },
      ],
    },
    article: {
      api: articleApi,
      requireExactRead: true,
      variants: ["default", "card", "overview-default"],
      fields: { title: 1, paragraphs: ["subtitle", "description"] },
      edges: [
        {
          api: articlesToWebsiteBuilderWidgetsApi,
          parentKey: "articleId",
          childKey: "websiteBuilderModuleWidgetId",
          variants: ["default"],
          source: "websiteBuilderWidget",
        },
      ],
    },
    blogCategory: {
      api: blogCategoryApi,
      requireExactRead: true,
      variants: ["default"],
      fields: { title: 1, paragraphs: ["subtitle", "description"] },
      edges: [
        {
          api: blogCategoriesToWebsiteBuilderWidgetsApi,
          parentKey: "categoryId",
          childKey: "websiteBuilderModuleWidgetId",
          variants: ["default"],
          source: "websiteBuilderWidget",
        },
      ],
    },
    ecommerceWidget: {
      api: ecommerceWidgetApi,
      variants: ["product-overview-default"],
      fields: { title: 2, paragraphs: ["description"] },
      routeChildren: { "product-overview-default": "product" },
    },
    product: {
      api: productApi,
      variants: ["default", "sold"],
      fields: {
        title: 1,
        paragraphs: ["shortDescription", "description"],
        statuses: { sold: { en: "Sold", ru: "Продано" } },
      },
      edges: [
        {
          api: productsToWebsiteBuilderWidgetsApi,
          parentKey: "productId",
          childKey: "websiteBuilderModuleWidgetId",
          variants: ["default"],
          source: "websiteBuilderWidget",
        },
      ],
    },
  },
};
