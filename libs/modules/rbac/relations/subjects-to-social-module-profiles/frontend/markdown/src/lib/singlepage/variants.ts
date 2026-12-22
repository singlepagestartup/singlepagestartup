import { nonPublicMarkdownRelation } from "@sps/shared-frontend-api";
import { render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";
import { render as renderAssistant } from "./assistant";
import { render as renderTelegramPersonalAiAgent } from "./telegram-personal-ai-agent";

export const content = {
  ...nonPublicMarkdownRelation,
  renderers: {
    default: renderDefault,
    hidden: renderHidden,
    assistant: renderAssistant,
    "telegram-personal-ai-agent": renderTelegramPersonalAiAgent,
  },
};
