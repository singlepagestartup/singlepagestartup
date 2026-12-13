import type { IContentRelation } from "@sps/shared-backend-api";
import { api } from "@sps/blog/relations/widgets-to-website-builder-module-widgets/sdk/server";

export const content = {
  api,
  variants: {
    default: {
      parent: "blog/models/widget",
      parentKey: "widgetId",
      childKey: "websiteBuilderModuleWidgetId",
      source: "website-builder/models/widget",
      parentVariants: [
        "article-feed-default",
        "article-find-grid",
        "article-find-guides",
        "article-list-default",
        "article-overview-ecommerce-module-product-list-card-default",
      ],
    },
  },
} satisfies IContentRelation;
