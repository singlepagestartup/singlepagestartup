import type { IContentRelation } from "@sps/shared-backend-api";
import { api } from "@sps/host/relations/pages-to-layouts/sdk/server";

export const content = {
  api,
  variants: {
    default: {
      parent: "host/models/page",
      parentKey: "pageId",
      childKey: "layoutId",
      source: "host/models/layout",
      scope: "chrome",
    },
  },
} satisfies IContentRelation;
