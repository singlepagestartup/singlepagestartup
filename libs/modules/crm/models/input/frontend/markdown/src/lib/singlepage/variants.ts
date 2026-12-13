import type { IContentModel } from "@sps/shared-frontend-api";
import { api } from "@sps/crm/models/input/sdk/server";
import { policy as policyDefault, render as renderDefault } from "./default";
import {
  policy as policyTextDefault,
  render as renderTextDefault,
} from "./text-default";
import {
  policy as policyTextareaDefault,
  render as renderTextareaDefault,
} from "./textarea-default";
import {
  policy as policySelectOptionDefault,
  render as renderSelectOptionDefault,
} from "./select-option-default";
import { render as renderHidden } from "./hidden";
import { render as renderNumberDefault } from "./number-default";

export const content = {
  api,
  variants: {
    default: policyDefault,
    "text-default": policyTextDefault,
    "textarea-default": policyTextareaDefault,
    "select-option-default": policySelectOptionDefault,
  },
  renderers: {
    default: renderDefault,
    "text-default": renderTextDefault,
    "textarea-default": renderTextareaDefault,
    "select-option-default": renderSelectOptionDefault,
    hidden: renderHidden,
    "number-default": renderNumberDefault,
  },
} satisfies IContentModel;
