import type { IContentModelVariant } from "@sps/shared-frontend-api";

import { publishOfferPrice } from "@sps/ecommerce/models/store/frontend/markdown/src/lib/singlepage/offer-price";

export { render } from "./Markdown";

export const policy = {
  fields: { title: 2, paragraphs: ["description"] },
  routeChild: "ecommerce/models/product",
  routeChildProject: publishOfferPrice,
} satisfies IContentModelVariant;
