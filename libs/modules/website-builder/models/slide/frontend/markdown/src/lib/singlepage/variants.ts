import type { IContentModel } from "@sps/shared-frontend-api";
import { api } from "@sps/website-builder/models/slide/sdk/server";
import { policy as policyDefault, render as renderDefault } from "./default";
import { render as renderPhoto } from "./photo";
import { render as renderHidden } from "./hidden";

export const content = {
  api,
  variants: {
    default: policyDefault,
  },
  renderers: {
    default: renderDefault,
    hidden: renderHidden,
    photo: renderPhoto,
  },
} satisfies IContentModel;
