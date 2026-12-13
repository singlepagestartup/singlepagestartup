import type { IContentRelation } from "@sps/shared-backend-api";
import { api } from "@sps/crm/relations/options-to-file-storage-module-files/sdk/server";

export const content = {
  api,
  variants: {
    default: {
      parent: "crm/models/option",
      parentKey: "optionId",
      parentVariants: ["default"],
      childKey: "fileStorageModuleFileId",
      source: "file-storage/models/file",
    },
  },
} satisfies IContentRelation;
