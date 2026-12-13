import type { IContentRelation } from "@sps/shared-frontend-api";
import { api } from "@sps/website-builder/relations/widgets-to-file-storage-module-files/sdk/server";
import { policy as policyDefault, render as renderDefault } from "./default";
import {
  policy as policyPriorityImage,
  render as renderPriorityImage,
} from "./priority-image";
import { render as renderHidden } from "./hidden";

export const content = {
  api,
  variants: {
    default: policyDefault,
    "priority-image": policyPriorityImage,
  },
  renderers: {
    default: renderDefault,
    "priority-image": renderPriorityImage,
    hidden: renderHidden,
  },
} satisfies IContentRelation;
