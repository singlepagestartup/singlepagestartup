import { nonPublicMarkdownModel } from "@sps/shared-frontend-api";
import { render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";
import { render as renderIdSidebarAiChat } from "./id-sidebar-ai-chat";
import { render as renderFormAiChat } from "./form-ai-chat";
import { render as renderIdAiChat } from "./id-ai-chat";
import { render as renderCustomerMemory } from "./customer-memory";

export const content = {
  ...nonPublicMarkdownModel,
  renderers: {
    default: renderDefault,
    hidden: renderHidden,
    "id-sidebar-ai-chat": renderIdSidebarAiChat,
    "form-ai-chat": renderFormAiChat,
    "id-ai-chat": renderIdAiChat,
    "customer-memory": renderCustomerMemory,
  },
};
