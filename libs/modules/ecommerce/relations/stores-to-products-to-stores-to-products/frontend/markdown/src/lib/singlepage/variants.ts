import { nonPublicMarkdownRelation } from "@sps/shared-frontend-api";
import { render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";
import { render as renderDelivery } from "./delivery";
import { render as renderAddOn } from "./add-on";
import { render as renderFulfilledBy } from "./fulfilled-by";

export const content = {
  ...nonPublicMarkdownRelation,
  renderers: {
    default: renderDefault,
    hidden: renderHidden,
    delivery: renderDelivery,
    "add-on": renderAddOn,
    "fulfilled-by": renderFulfilledBy,
  },
};
