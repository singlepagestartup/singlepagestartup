import { nonPublicMarkdownRelation } from "@sps/shared-frontend-api";
import { render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";
import { render as renderAvatar } from "./avatar";
import { render as renderAvatarHistory } from "./avatar-history";

export const content = {
  ...nonPublicMarkdownRelation,
  renderers: {
    default: renderDefault,
    hidden: renderHidden,
    avatar: renderAvatar,
    "avatar-history": renderAvatarHistory,
  },
};
