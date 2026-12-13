import type { IContentRelation } from "@sps/shared-backend-api";
import { api } from "@sps/crm/relations/widgets-to-website-builder-module-widgets/sdk/server";

export const content = {
  api,
  variants: {
    default: {
      parent: "crm/models/widget",
      parentKey: "widgetId",
      parentVariants: ["form-list-default"],
      childKey: "websiteBuilderModuleWidgetId",
      source: "website-builder/models/widget",
    },
  },
} satisfies IContentRelation;
