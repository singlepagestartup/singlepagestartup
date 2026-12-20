import type { IContentRelation } from "@sps/shared-frontend-api";
import { api } from "@sps/social/relations/profiles-to-ecommerce-module-products/sdk/server";
import { policy as policyDefault, render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";
import { render as renderPublication } from "./publication";

export const content = {
  api,
  variants: {
    default: policyDefault,
  },
  renderers: {
    default: renderDefault,
    hidden: renderHidden,
    publication: renderPublication,
  },
} satisfies IContentRelation;
