import type { IContentRelation } from "@sps/shared-backend-api";
import { api } from "@sps/website-builder/relations/widgets-to-logotypes/sdk/server";

export const content = {
  api,
  variants: {
    default: {
      parent: "website-builder/models/widget",
      parentKey: "widgetId",
      parentVariants: ["navbar-default", "footer-default", "footer-ai-chat"],
      childKey: "logotypeId",
      source: "website-builder/models/logotype",
    },
  },
} satisfies IContentRelation;
