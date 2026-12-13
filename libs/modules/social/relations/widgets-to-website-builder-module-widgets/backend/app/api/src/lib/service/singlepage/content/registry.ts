import type { IContentRelation } from "@sps/shared-backend-api";
import { api } from "@sps/social/relations/widgets-to-website-builder-module-widgets/sdk/server";

export const content = {
  api,
  variants: {
    default: {
      parent: "social/models/widget",
      parentKey: "widgetId",
      parentVariants: ["author-list-default", "author-overview-default"],
      childKey: "websiteBuilderModuleWidgetId",
      source: "website-builder/models/widget",
    },
  },
} satisfies IContentRelation;
