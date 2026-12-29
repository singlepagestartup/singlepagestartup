import type { IContentRelation } from "@sps/shared-frontend-api";
import { api } from "@sps/blog/relations/articles-to-website-builder-module-widgets/sdk/server";
import { policy as policyDefault, render as renderDefault } from "./default";
import { render as renderInlineSlider } from "./inline-slider";
import { render as renderHidden } from "./hidden";

import { render as renderPrivate } from "./private";

export const content = {
  api,
  variants: {
    default: policyDefault,
  },
  renderers: {
    private: renderPrivate,
    default: renderDefault,
    hidden: renderHidden,
    "inline-slider": renderInlineSlider,
  },
} satisfies IContentRelation;
