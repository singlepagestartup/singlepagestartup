import type { IContentRelationVariant } from "@sps/shared-frontend-api";

import { publishCatalogPrice } from "@sps/ecommerce/models/store/frontend/markdown/src/lib/singlepage/offer-price";

export { render } from "./Markdown";

export const policy = {
  parent: "ecommerce/models/widget",
  parentKey: "widgetId",
  parentVariants: ["product-list-default"],
  parentView: "all",
  view: "card",
  childProject: publishCatalogPrice,
  childKey: "productId",
  source: "ecommerce/models/product",
} satisfies IContentRelationVariant;
