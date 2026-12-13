import type { IContentModel } from "@sps/shared-frontend-api";
import { api } from "@sps/ecommerce/models/category/sdk/server";
import { policy as policyDefault, render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";

export const content = {
  api,
  requireExactRead: true,
  routeSource: "ecommerce.categories",
  variants: {
    default: policyDefault,
  },
  renderers: {
    default: renderDefault,
    hidden: renderHidden,
  },
} satisfies IContentModel;
