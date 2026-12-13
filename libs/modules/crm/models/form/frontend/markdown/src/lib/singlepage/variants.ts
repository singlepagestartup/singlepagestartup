import type { IContentModel } from "@sps/shared-frontend-api";
import { api } from "@sps/crm/models/form/sdk/server";
import { policy as policyDefault, render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";
import { render as renderRequestFieldsDefault } from "./request-fields-default";

export const content = {
  api,
  variants: {
    default: policyDefault,
  },
  renderers: {
    default: renderDefault,
    hidden: renderHidden,
    "request-fields-default": renderRequestFieldsDefault,
  },
} satisfies IContentModel;
