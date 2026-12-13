import type { IContentRelation } from "@sps/shared-frontend-api";
import { api } from "@sps/ecommerce/relations/products-to-file-storage-module-files/sdk/server";
import {
  policy as policyAttachmentDefault,
  render as renderAttachmentDefault,
} from "./attachment-default";
import { policy as policyDefault, render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";

export const content = {
  api,
  variants: {
    "attachment-default": policyAttachmentDefault,
    default: policyDefault,
  },
  renderers: {
    "attachment-default": renderAttachmentDefault,
    default: renderDefault,
    hidden: renderHidden,
  },
} satisfies IContentRelation;
