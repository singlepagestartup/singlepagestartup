import type { IContentRelation } from "@sps/shared-backend-api";
import { api } from "@sps/website-builder/relations/widgets-to-sliders/sdk/server";

export const content = {
  api,
  variants: {
    default: {
      parent: "website-builder/models/widget",
      parentKey: "widgetId",
      childKey: "sliderId",
      source: "website-builder/models/slider",
      parentVariants: ["default", "content-collection", "content-default"],
    },
  },
} satisfies IContentRelation;
