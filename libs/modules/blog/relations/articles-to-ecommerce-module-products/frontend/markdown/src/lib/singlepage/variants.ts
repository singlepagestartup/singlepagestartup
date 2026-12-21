import type { IContentRelation } from "@sps/shared-frontend-api";
import { api } from "@sps/blog/relations/articles-to-ecommerce-module-products/sdk/server";
import { policy as policyDefault, render as renderDefault } from "./default";
import {
  policy as policySubscription,
  render as renderSubscription,
} from "./subscription";
import { render as renderHidden } from "./hidden";
import { render as renderAccess } from "./access";

export const content = {
  api,
  variants: {
    default: policyDefault,
    subscription: policySubscription,
  },
  renderers: {
    default: renderDefault,
    subscription: renderSubscription,
    hidden: renderHidden,
    access: renderAccess,
  },
} satisfies IContentRelation;
