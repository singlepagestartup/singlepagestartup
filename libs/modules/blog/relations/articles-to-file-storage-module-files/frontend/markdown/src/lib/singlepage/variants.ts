import type { IContentRelation } from "@sps/shared-frontend-api";
import { api } from "@sps/blog/relations/articles-to-file-storage-module-files/sdk/server";
import { policy as policyDefault, render as renderDefault } from "./default";
import {
  policy as policyGuideCover,
  render as renderGuideCover,
} from "./guide-cover";
import { render as renderHidden } from "./hidden";
import { render as renderPrivate } from "./private";
import { render as renderInlineImage } from "./inline-image";

export const content = {
  api,
  variants: {
    default: policyDefault,
    "guide-cover": policyGuideCover,
  },
  renderers: {
    "inline-image": renderInlineImage,
    default: renderDefault,
    "guide-cover": renderGuideCover,
    hidden: renderHidden,
    private: renderPrivate,
  },
} satisfies IContentRelation;
