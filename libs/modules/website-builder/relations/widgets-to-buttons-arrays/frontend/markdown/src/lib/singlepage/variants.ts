import type { IContentRelation } from "@sps/shared-frontend-api";
import { api } from "@sps/website-builder/relations/widgets-to-buttons-arrays/sdk/server";
import { policy as policyDefault, render as renderDefault } from "./default";
import {
  policy as policyAdditional,
  render as renderAdditional,
} from "./additional";
import { policy as policyExtra, render as renderExtra } from "./extra";
import { render as renderHidden } from "./hidden";

export const content = {
  api,
  variants: {
    default: policyDefault,
    additional: policyAdditional,
    extra: policyExtra,
  },
  renderers: {
    default: renderDefault,
    additional: renderAdditional,
    extra: renderExtra,
    hidden: renderHidden,
  },
} satisfies IContentRelation;
