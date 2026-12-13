import type { IContentRelation } from "@sps/shared-frontend-api";
import { api } from "@sps/host/relations/pages-to-layouts/sdk/server";
import { policy as policyDefault, render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";
import { render as renderAdditional } from "./additional";

export const content = {
  api,
  variants: {
    default: policyDefault,
  },
  renderers: {
    default: renderDefault,
    hidden: renderHidden,
    additional: renderAdditional,
  },
} satisfies IContentRelation;
