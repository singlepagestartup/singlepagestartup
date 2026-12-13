import type { IContentModel } from "@sps/shared-backend-api";
import { api } from "@sps/file-storage/models/widget/sdk/server";

export const content = {
  api,
  requireExactRead: true,
  variants: { default: {} },
} satisfies IContentModel;
