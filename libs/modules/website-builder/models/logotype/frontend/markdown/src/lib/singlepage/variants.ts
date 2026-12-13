import type { IContentModel } from "@sps/shared-frontend-api";
import { api } from "@sps/website-builder/models/logotype/sdk/server";
import { policy as policyDefault, render as renderDefault } from "./default";
import {
  policy as policyBrandAiChat,
  render as renderBrandAiChat,
} from "./brand-ai-chat";
import { policy as policyWordmark, render as renderWordmark } from "./wordmark";
import { render as renderHidden } from "./hidden";

export const content = {
  api,
  requireExactRead: true,
  variants: {
    default: policyDefault,
    "brand-ai-chat": policyBrandAiChat,
    wordmark: policyWordmark,
  },
  renderers: {
    default: renderDefault,
    "brand-ai-chat": renderBrandAiChat,
    wordmark: renderWordmark,
    hidden: renderHidden,
  },
} satisfies IContentModel;
