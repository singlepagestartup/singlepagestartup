import { nonPublicMarkdownModel } from "@sps/shared-frontend-api";
import { render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";
import { render as renderPurchaseAiChat } from "./purchase-ai-chat";

export const content = {
  ...nonPublicMarkdownModel,
  renderers: {
    default: renderDefault,
    hidden: renderHidden,
    "purchase-ai-chat": renderPurchaseAiChat,
  },
};
