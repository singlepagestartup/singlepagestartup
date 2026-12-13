import type { IContentModel } from "@sps/shared-frontend-api";
import { api } from "@sps/ecommerce/models/store/sdk/server";
import { policy as policyDefault, render as renderDefault } from "./default";
import {
  policy as policyHeaderDefault,
  render as renderHeaderDefault,
} from "./header-default";
import { policy as policyPrimary, render as renderPrimary } from "./primary";
import { policy as policyDelivery, render as renderDelivery } from "./delivery";
import { policy as policyService, render as renderService } from "./service";
import { render as renderHidden } from "./hidden";

export const content = {
  api,
  requireExactRead: true,
  routeSource: "ecommerce.stores",
  variants: {
    default: policyDefault,
    "header-default": policyHeaderDefault,
    primary: policyPrimary,
    delivery: policyDelivery,
    service: policyService,
  },
  renderers: {
    default: renderDefault,
    "header-default": renderHeaderDefault,
    primary: renderPrimary,
    delivery: renderDelivery,
    service: renderService,
    hidden: renderHidden,
  },
} satisfies IContentModel;
