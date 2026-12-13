import type { IContentRelation } from "@sps/shared-frontend-api";
import { api } from "@sps/ecommerce/relations/products-to-website-builder-module-widgets/sdk/server";
import { policy as policyDefault, render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";

export const content = {
  api,
  variants: {
    default: policyDefault,
  },
  renderers: {
    default: renderDefault,
    hidden: renderHidden,
  },
} satisfies IContentRelation;
