import type { IContentModel } from "@sps/shared-backend-api";
import { api } from "@sps/website-builder/models/buttons-array/sdk/server";

export const content = {
  api,
  variants: {
    actions: {},
    "actions-full": {},
    default: {},
    navigation: {},
    "navigation-inline": {},
  },
} satisfies IContentModel;
