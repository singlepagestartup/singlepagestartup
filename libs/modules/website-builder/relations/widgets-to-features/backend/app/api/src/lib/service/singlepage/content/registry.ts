import type { IContentRelation } from "@sps/shared-backend-api";
import { api } from "@sps/website-builder/relations/widgets-to-features/sdk/server";

export const content = {
  api,
  variants: {
    default: {
      parent: "website-builder/models/widget",
      parentKey: "widgetId",
      childKey: "featureId",
      source: "website-builder/models/feature",
    },
  },
} satisfies IContentRelation;
