import type { IContentModel } from "@sps/shared-frontend-api";
import { policy as policyDefault, render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";
import { render as renderNoindex } from "./noindex";
import { render as renderRedirect } from "./redirect";

export const content = {
  variants: {
    default: policyDefault,
  },
  renderers: {
    default: renderDefault,
    hidden: renderHidden,
    noindex: renderNoindex,
    redirect: renderRedirect,
  },
} satisfies IContentModel;
