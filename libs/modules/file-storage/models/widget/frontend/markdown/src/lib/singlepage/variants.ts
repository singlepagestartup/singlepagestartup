import type { IContentModel } from "@sps/shared-frontend-api";
import { api } from "@sps/file-storage/models/widget/sdk/server";
import { policy as policyDefault, render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";

export const content = {
  api,
  requireExactRead: true,
  variants: {
    default: policyDefault,
  },
  renderers: {
    default: renderDefault,
    hidden: renderHidden,
  },
} satisfies IContentModel;
