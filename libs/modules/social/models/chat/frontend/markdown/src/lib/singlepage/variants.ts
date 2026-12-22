import { nonPublicMarkdownModel } from "@sps/shared-frontend-api";
import { render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";
import { render as renderIdAiChat } from "./id-ai-chat";
import { render as renderTelegram } from "./telegram";
import { render as renderKnowledge } from "./knowledge";
import { render as renderAiChat } from "./ai-chat";
import { render as renderCustomerWork } from "./customer-work";
import { render as renderStoreEmployee } from "./store-employee";

export const content = {
  ...nonPublicMarkdownModel,
  renderers: {
    default: renderDefault,
    hidden: renderHidden,
    "id-ai-chat": renderIdAiChat,
    telegram: renderTelegram,
    knowledge: renderKnowledge,
    "ai-chat": renderAiChat,
    "customer-work": renderCustomerWork,
    "store-employee": renderStoreEmployee,
  },
};
