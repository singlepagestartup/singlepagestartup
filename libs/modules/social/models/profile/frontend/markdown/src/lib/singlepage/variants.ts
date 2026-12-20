import type { IContentModel } from "@sps/shared-frontend-api";
import { api } from "@sps/social/models/profile/sdk/server";
import { authorApi, authorRecord } from "./helpers";
import { policy as policyAuthor, render as renderAuthor } from "./author";
import { render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";
import { render as renderAuthorCardDefault } from "./author-card-default";
import { render as renderAuthorBylineDefault } from "./author-byline-default";
import { render as renderAuthorOverviewDefault } from "./author-overview-default";
import { render as renderAgentIdAiChat } from "./agent-id-ai-chat";
import { render as renderIdSettingsAiChat } from "./id-settings-ai-chat";
import { render as renderThreadListSidebarAiChat } from "./thread-list-sidebar-ai-chat";
import { render as renderArtificialIntelligence } from "./artificial-intelligence";
import { render as renderAgent } from "./agent";
import { render as renderTelegram } from "./telegram";

export const content = {
  api: authorApi,
  requireExactRead: true,
  routeSource: "social.profiles",
  async search({ after, limit, signal }) {
    const rows = await api.authorFind({
      params: { after, limit },
      options: {
        cache: "no-store",
        credentials: "omit",
        redirect: "error",
        headers: { "Cache-Control": "no-store", "X-SPS-Consistency": "1" },
        signal,
      },
    });
    return rows.map(authorRecord);
  },
  variants: {
    author: policyAuthor,
  },
  renderers: {
    author: renderAuthor,
    default: renderDefault,
    hidden: renderHidden,
    "author-card-default": renderAuthorCardDefault,
    "author-byline-default": renderAuthorBylineDefault,
    "author-overview-default": renderAuthorOverviewDefault,
    "agent-id-ai-chat": renderAgentIdAiChat,
    "id-settings-ai-chat": renderIdSettingsAiChat,
    "thread-list-sidebar-ai-chat": renderThreadListSidebarAiChat,
    "artificial-intelligence": renderArtificialIntelligence,
    agent: renderAgent,
    telegram: renderTelegram,
  },
} satisfies IContentModel;
