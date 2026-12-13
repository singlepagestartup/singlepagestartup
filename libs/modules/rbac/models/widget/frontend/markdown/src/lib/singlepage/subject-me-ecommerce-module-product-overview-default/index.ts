import type { IContentModelVariant } from "@sps/shared-frontend-api";
import { productDetails } from "../product-details";
import { presentation } from "../projection";

export { render } from "./Markdown";

export const policy = {
  ...presentation,
  routeChild: "ecommerce/models/product",
  children: productDetails,
} satisfies IContentModelVariant;
