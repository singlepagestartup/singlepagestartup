import type { IContentRelation } from "@sps/shared-frontend-api";
import { api } from "@sps/host/relations/layouts-to-widgets/sdk/server";
import { policy as policyDefault, render as renderDefault } from "./default";
import {
  policy as policyAdditional,
  render as renderAdditional,
} from "./additional";
import { render as renderHidden } from "./hidden";

export const content = {
  api,
  variants: {
    default: policyDefault,
    additional: policyAdditional,
  },
  renderers: {
    default: renderDefault,
    additional: renderAdditional,
    hidden: renderHidden,
  },
} satisfies IContentRelation;
