import type { IContentModelVariant } from "@sps/shared-frontend-api";
import { publishOfferPrice } from "@sps/ecommerce/models/store/frontend/markdown/src/lib/singlepage/offer-price";
import { productDetails } from "../product-details";
import { presentation } from "../projection";

export { render } from "./Markdown";

export const policy = {
  ...presentation,
  routeChild: "ecommerce/models/product",
  routeChildProject: publishOfferPrice,
  children: productDetails,
} satisfies IContentModelVariant;
