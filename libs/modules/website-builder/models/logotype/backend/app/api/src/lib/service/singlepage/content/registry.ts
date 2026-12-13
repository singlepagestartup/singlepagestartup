import type { IContentModel } from "@sps/shared-backend-api";
import { api } from "@sps/website-builder/models/logotype/sdk/server";

const logotype = { fields: { action: true } } as const;

export const content = {
  api,
  requireExactRead: true,
  variants: {
    default: logotype,
    "brand-ai-chat": logotype,
    wordmark: logotype,
  },
} satisfies IContentModel;
