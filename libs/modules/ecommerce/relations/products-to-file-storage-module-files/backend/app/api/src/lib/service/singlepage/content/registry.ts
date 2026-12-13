import type {
  IContentRelation,
  IContentRelationVariant,
} from "@sps/shared-backend-api";
import { api } from "@sps/ecommerce/relations/products-to-file-storage-module-files/sdk/server";

const placement = {
  parent: "ecommerce/models/product",
  parentKey: "productId",
  parentView: "all",
  childKey: "fileStorageModuleFileId",
  source: "file-storage/models/file",
} satisfies IContentRelationVariant;

export const content = {
  api,
  variants: {
    default: placement,
  },
} satisfies IContentRelation;
