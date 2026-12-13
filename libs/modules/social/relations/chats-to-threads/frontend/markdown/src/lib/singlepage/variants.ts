import { nonPublicMarkdownRelation } from "@sps/shared-frontend-api";
import { render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";
import { render as renderOrderSupport } from "./order-support";

export const content = {
  ...nonPublicMarkdownRelation,
  renderers: {
    default: renderDefault,
    hidden: renderHidden,
    "order-support": renderOrderSupport,
  },
};
