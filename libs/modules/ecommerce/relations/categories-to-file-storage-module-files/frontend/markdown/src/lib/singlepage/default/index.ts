import type { IContentRelationVariant } from "@sps/shared-frontend-api";

export { render } from "./Markdown";

const placement = {
  parent: "ecommerce/models/category",
  parentKey: "categoryId",
  parentView: "all",
  childKey: "fileStorageModuleFileId",
  source: "file-storage/models/file",
} satisfies IContentRelationVariant;

export const policy = placement;
