import type { IContentRelation } from "@sps/shared-backend-api";
import { api } from "@sps/host/relations/widgets-to-external-widgets/sdk/server";

export const content = {
  api,
  variants: {
    default: {
      parent: "host/models/widget",
      parentKey: "widgetId",
      childKey: "externalWidgetId",
      source: (row) =>
        typeof row.externalModule === "string"
          ? `${row.externalModule}/models/widget`
          : undefined,
    },
  },
} satisfies IContentRelation;
