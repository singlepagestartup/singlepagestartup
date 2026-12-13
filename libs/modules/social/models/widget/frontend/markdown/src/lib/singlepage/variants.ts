import type { IContentModel } from "@sps/shared-frontend-api";
import { api } from "@sps/social/models/widget/sdk/server";
import {
  policy as policyAuthorListDefault,
  render as renderAuthorListDefault,
} from "./author-list-default";
import {
  policy as policyAuthorOverviewDefault,
  render as renderAuthorOverviewDefault,
} from "./author-overview-default";
import {
  policy as policyProfileOverviewDefault,
  render as renderProfileOverviewDefault,
} from "./profile-overview-default";
import { render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";
import { render as renderChatListDefault } from "./chat-list-default";
import { render as renderChatOverviewDefault } from "./chat-overview-default";

export const content = {
  api,
  variants: {
    "author-list-default": policyAuthorListDefault,
    "author-overview-default": policyAuthorOverviewDefault,
    "profile-overview-default": policyProfileOverviewDefault,
  },
  renderers: {
    "author-list-default": renderAuthorListDefault,
    "author-overview-default": renderAuthorOverviewDefault,
    "profile-overview-default": renderProfileOverviewDefault,
    default: renderDefault,
    hidden: renderHidden,
    "chat-list-default": renderChatListDefault,
    "chat-overview-default": renderChatOverviewDefault,
  },
} satisfies IContentModel;
