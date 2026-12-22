import { nonPublicMarkdownModel } from "@sps/shared-frontend-api";
import { render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";
import { render as renderPersonal } from "./personal";

export const content = {
  ...nonPublicMarkdownModel,
  renderers: {
    default: renderDefault,
    hidden: renderHidden,
    personal: renderPersonal,
  },
};
