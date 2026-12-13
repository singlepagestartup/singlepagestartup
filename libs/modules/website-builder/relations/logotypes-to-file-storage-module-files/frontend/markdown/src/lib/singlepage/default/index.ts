import type { IContentRelationVariant } from "@sps/shared-frontend-api";

export { render } from "./Markdown";

export const policy = {
  parent: "website-builder/models/logotype",
  parentKey: "logotypeId",
  parentVariants: ["default", "brand-ai-chat", "wordmark"],
  childKey: "fileStorageModuleFileId",
  source: "file-storage/models/file",
} satisfies IContentRelationVariant;
