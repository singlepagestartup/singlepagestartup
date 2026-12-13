import type { IContentRelationVariant } from "@sps/shared-frontend-api";

export { render } from "./Markdown";

export const placement = {
  parent: "blog/models/article",
  parentKey: "articleId",
  childKey: "fileStorageModuleFileId",
  source: "file-storage/models/file",
} satisfies IContentRelationVariant;

export const policy = [
  placement,
  { ...placement, parentView: "card" },
  { ...placement, parentView: "guide-card" },
] satisfies readonly IContentRelationVariant[];
