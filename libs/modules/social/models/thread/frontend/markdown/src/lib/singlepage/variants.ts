import { nonPublicMarkdownModel } from "@sps/shared-frontend-api";
import { render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";
import { render as renderListItemSidebarAiChat } from "./list-item-sidebar-ai-chat";
import { render as renderDownloadAiChat } from "./download-ai-chat";
import { render as renderIdAiChat } from "./id-ai-chat";
import { render as renderClosed } from "./closed";
import { render as renderSupport } from "./support";

export const content = {
  ...nonPublicMarkdownModel,
  renderers: {
    default: renderDefault,
    hidden: renderHidden,
    "list-item-sidebar-ai-chat": renderListItemSidebarAiChat,
    "download-ai-chat": renderDownloadAiChat,
    "id-ai-chat": renderIdAiChat,
    closed: renderClosed,
    support: renderSupport,
  },
};
