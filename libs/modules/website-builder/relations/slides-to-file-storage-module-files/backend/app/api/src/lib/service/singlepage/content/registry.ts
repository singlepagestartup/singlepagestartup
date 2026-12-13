import type { IContentRelation } from "@sps/shared-backend-api";
import { api } from "@sps/website-builder/relations/slides-to-file-storage-module-files/sdk/server";

export const content = {
  api,
  variants: {
    default: {
      parent: "website-builder/models/slide",
      parentKey: "slideId",
      childKey: "fileStorageModuleFileId",
      source: "file-storage/models/file",
    },
  },
} satisfies IContentRelation;
