import type { IContentRelation } from "@sps/shared-backend-api";
import { api } from "@sps/rbac/relations/widgets-to-crm-module-widgets/sdk/server";

export const content = {
  api,
  variants: {
    default: {
      parent: "rbac/models/widget",
      parentKey: "widgetId",
      parentVariants: ["subject-me-crm-module-form-request-create"],
      childKey: "crmModuleWidgetId",
      source: "crm/models/widget",
    },
  },
} satisfies IContentRelation;
