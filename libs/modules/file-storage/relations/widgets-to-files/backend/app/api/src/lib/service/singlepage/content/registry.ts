import type { IContentRelation } from "@sps/shared-backend-api";
import { api } from "@sps/file-storage/relations/widgets-to-files/sdk/server";

export const content = {
  api,
  variants: {
    default: {
      parent: "file-storage/models/widget",
      parentKey: "widgetId",
      parentVariants: ["default"],
      childKey: "fileId",
      source: "file-storage/models/file",
    },
  },
} satisfies IContentRelation;
