import { nonPublicMarkdownModel } from "@sps/shared-frontend-api";
import { render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";
import { render as renderListAiChat } from "./list-ai-chat";

export const content = {
  ...nonPublicMarkdownModel,
  renderers: {
    default: renderDefault,
    hidden: renderHidden,
    "list-ai-chat": renderListAiChat,
  },
};
