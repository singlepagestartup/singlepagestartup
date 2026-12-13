import type { IContentRelation } from "@sps/shared-backend-api";
import { api } from "@sps/host/relations/layouts-to-widgets/sdk/server";

export const content = {
  api,
  variants: {
    default: {
      parent: "host/models/layout",
      parentKey: "layoutId",
      childKey: "widgetId",
      source: "host/models/widget",
    },
    additional: {
      parent: "host/models/layout",
      parentKey: "layoutId",
      childKey: "widgetId",
      source: "host/models/widget",
    },
  },
} satisfies IContentRelation;
