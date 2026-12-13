import type { IContentModel } from "@sps/shared-backend-api";
import { api } from "@sps/website-builder/models/slider/sdk/server";

export const content = {
  api,
  variants: {
    default: {},
  },
} satisfies IContentModel;
