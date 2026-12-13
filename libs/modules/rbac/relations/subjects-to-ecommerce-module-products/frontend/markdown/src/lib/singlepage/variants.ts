import { nonPublicMarkdownRelation } from "@sps/shared-frontend-api";
import { render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";
import { render as renderOwner } from "./owner";
import { render as renderStoreExpert } from "./store-expert";

export const content = {
  ...nonPublicMarkdownRelation,
  renderers: {
    default: renderDefault,
    hidden: renderHidden,
    owner: renderOwner,
    "store-expert": renderStoreExpert,
  },
};
