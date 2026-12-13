import type { IContentModel } from "@sps/shared-frontend-api";
import { api } from "@sps/crm/models/widget/sdk/server";
import {
  policy as policyFormListDefault,
  render as renderFormListDefault,
} from "./form-list-default";
import { render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";

export const content = {
  api,
  variants: {
    "form-list-default": policyFormListDefault,
  },
  renderers: {
    "form-list-default": renderFormListDefault,
    default: renderDefault,
    hidden: renderHidden,
  },
} satisfies IContentModel;
