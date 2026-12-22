import { nonPublicMarkdownModel } from "@sps/shared-frontend-api";
import { render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";
import { render as renderChatSidebarItem } from "./chat-sidebar-item";
import { render as renderClosed } from "./closed";
import { render as renderSupport } from "./support";
import { render as renderCustom } from "./custom";
import { render as renderTelegram } from "./telegram";

export const content = {
  ...nonPublicMarkdownModel,
  renderers: {
    default: renderDefault,
    hidden: renderHidden,
    "chat-sidebar-item": renderChatSidebarItem,
    closed: renderClosed,
    support: renderSupport,
    custom: renderCustom,
    telegram: renderTelegram,
  },
};
