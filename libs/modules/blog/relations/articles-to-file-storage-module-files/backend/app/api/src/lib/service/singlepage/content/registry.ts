import type {
  IContentRelation,
  IContentRelationVariant,
} from "@sps/shared-backend-api";
import { api } from "@sps/blog/relations/articles-to-file-storage-module-files/sdk/server";

const placement = {
  parent: "blog/models/article",
  parentKey: "articleId",
  childKey: "fileStorageModuleFileId",
  source: "file-storage/models/file",
} satisfies IContentRelationVariant;

export const content = {
  api,
  variants: {
    default: [placement, { ...placement, parentView: "card" }],
  },
} satisfies IContentRelation;
