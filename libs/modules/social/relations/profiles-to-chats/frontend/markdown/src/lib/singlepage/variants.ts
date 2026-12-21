import { nonPublicMarkdownRelation } from "@sps/shared-frontend-api";
import { render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";
import { render as renderInvited } from "./invited";
import { render as renderTelegramPersonalAiAgent } from "./telegram-personal-ai-agent";
import { render as renderTelegramSystemAgent } from "./telegram-system-agent";

export const content = {
  ...nonPublicMarkdownRelation,
  renderers: {
    default: renderDefault,
    hidden: renderHidden,
    invited: renderInvited,
    "telegram-personal-ai-agent": renderTelegramPersonalAiAgent,
    "telegram-system-agent": renderTelegramSystemAgent,
  },
};
