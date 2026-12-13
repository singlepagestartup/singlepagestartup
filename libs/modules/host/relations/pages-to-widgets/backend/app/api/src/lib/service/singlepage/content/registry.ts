import type { IContentRelation } from "@sps/shared-backend-api";
import { api } from "@sps/host/relations/pages-to-widgets/sdk/server";

export const content = {
  api,
  variants: {
    default: {
      parent: "host/models/page",
      parentKey: "pageId",
      childKey: "widgetId",
      source: "host/models/widget",
    },
  },
} satisfies IContentRelation;
