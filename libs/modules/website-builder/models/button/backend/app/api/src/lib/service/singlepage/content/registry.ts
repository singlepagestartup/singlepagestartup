import type { IContentModel } from "@sps/shared-backend-api";
import { api } from "@sps/website-builder/models/button/sdk/server";

const link = { fields: { action: true } } as const;

export const content = {
  api,
  variants: {
    action: link,
    "action-inverse": link,
    "action-outline-inverse": link,
    default: link,
    ghost: link,
    link: link,
    navigation: link,
    "navigation-inverse": link,
    primary: link,
    repository: link,
    "repository-link": link,
    secondary: link,
    "text-action": link,
  },
} satisfies IContentModel;
