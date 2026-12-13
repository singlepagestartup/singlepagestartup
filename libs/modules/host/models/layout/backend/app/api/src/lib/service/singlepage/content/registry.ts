import type { IContentModel } from "@sps/shared-backend-api";
import { api } from "@sps/host/models/layout/sdk/server";

export const content = {
  api,
  variants: {
    default: {},
  },
} satisfies IContentModel;
