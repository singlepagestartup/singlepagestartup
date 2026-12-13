import type { IContentRelationVariant } from "@sps/shared-frontend-api";

export { render } from "./Markdown";

export const policy = {
  parent: "ecommerce/models/product",
  parentKey: "productId",
  childKey: "websiteBuilderModuleWidgetId",
  source: "website-builder/models/widget",
} satisfies IContentRelationVariant;
