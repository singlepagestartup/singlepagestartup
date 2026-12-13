import type { IContentRelation } from "@sps/shared-backend-api";
import { api } from "@sps/website-builder/relations/logotypes-to-file-storage-module-files/sdk/server";

export const content = {
  api,
  variants: {
    default: {
      parent: "website-builder/models/logotype",
      parentKey: "logotypeId",
      parentVariants: ["default", "brand-ai-chat", "wordmark"],
      childKey: "fileStorageModuleFileId",
      source: "file-storage/models/file",
    },
  },
} satisfies IContentRelation;
