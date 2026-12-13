import type { IContentModel } from "@sps/shared-frontend-api";
import { api } from "@sps/ecommerce/models/product/sdk/server";
import { policy as policyDefault, render as renderDefault } from "./default";
import { policy as policySold, render as renderSold } from "./sold";
import { render as renderHidden } from "./hidden";

export const content = {
  api,
  requireExactRead: true,
  routeSource: "ecommerce.products",
  variants: {
    default: policyDefault,
    sold: policySold,
  },
  renderers: {
    default: renderDefault,
    sold: renderSold,
    hidden: renderHidden,
  },
} satisfies IContentModel;
