import type { IContentRelationVariant } from "@sps/shared-frontend-api";

export { render } from "./Markdown";

const placement = {
  parent: "ecommerce/models/product",
  parentKey: "productId",
  parentView: "all",
  childKey: "fileStorageModuleFileId",
  source: "file-storage/models/file",
} satisfies IContentRelationVariant;

export const policy = placement;
