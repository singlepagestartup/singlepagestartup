import type { IContentRelationVariant } from "@sps/shared-frontend-api";

import { publishStorePrices } from "@sps/ecommerce/models/store/frontend/markdown/src/lib/singlepage/offer-price";

export { render } from "./Markdown";

export const policy = {
  parent: "ecommerce/models/category",
  parentKey: "categoryId",
  view: "card",
  childProject: publishStorePrices,
  childKey: "productId",
  source: "ecommerce/models/product",
} satisfies IContentRelationVariant;
