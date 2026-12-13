import type { IContentRelation } from "@sps/shared-frontend-api";
import { api } from "@sps/ecommerce/relations/categories-to-website-builder-module-widgets/sdk/server";
import { policy as policyDefault, render as renderDefault } from "./default";
import { policy as policyOverview, render as renderOverview } from "./overview";
import { render as renderHidden } from "./hidden";

export const content = {
  api,
  variants: {
    default: policyDefault,
    overview: policyOverview,
  },
  renderers: {
    default: renderDefault,
    overview: renderOverview,
    hidden: renderHidden,
  },
} satisfies IContentRelation;
