import { nonPublicMarkdownModel } from "@sps/shared-frontend-api";
import { render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";
import { render as renderAiExecution } from "./ai-execution";
import { render as renderTyping } from "./typing";
import { render as renderChatButton } from "./chat-button";

export const content = {
  ...nonPublicMarkdownModel,
  renderers: {
    default: renderDefault,
    hidden: renderHidden,
    "ai-execution": renderAiExecution,
    typing: renderTyping,
    "chat-button": renderChatButton,
  },
};
