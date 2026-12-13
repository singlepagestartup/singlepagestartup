import type { IContentRelationVariant } from "@sps/shared-frontend-api";

export { render } from "./Markdown";

export const policy = {
  parent: "crm/models/option",
  parentKey: "optionId",
  parentVariants: ["default"],
  childKey: "fileStorageModuleFileId",
  source: "file-storage/models/file",
} satisfies IContentRelationVariant;
