import { nonPublicMarkdownRelation } from "@sps/shared-frontend-api";
import { render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";
import { render as renderOrderSupport } from "./order-support";
import { render as renderCustom } from "./custom";
import { render as renderTelegram } from "./telegram";

export const content = {
  ...nonPublicMarkdownRelation,
  renderers: {
    default: renderDefault,
    hidden: renderHidden,
    "order-support": renderOrderSupport,
    custom: renderCustom,
    telegram: renderTelegram,
  },
};
