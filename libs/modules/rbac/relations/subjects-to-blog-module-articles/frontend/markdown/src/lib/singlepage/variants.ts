import { nonPublicMarkdownRelation } from "@sps/shared-frontend-api";
import { render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";
import { render as renderPublication } from "./publication";

export const content = {
  ...nonPublicMarkdownRelation,
  renderers: {
    default: renderDefault,
    hidden: renderHidden,
    publication: renderPublication,
  },
};
