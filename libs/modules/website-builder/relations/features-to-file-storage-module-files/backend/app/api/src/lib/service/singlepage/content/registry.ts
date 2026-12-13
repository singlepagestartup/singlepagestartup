import type {
  IContentRelation,
  IContentRelationVariant,
} from "@sps/shared-backend-api";
import { api } from "@sps/website-builder/relations/features-to-file-storage-module-files/sdk/server";

const placement = {
  parent: "website-builder/models/feature",
  parentKey: "featureId",
  parentVariants: ["card", "default", "landing-introduction", "preview-scroll"],
  childKey: "fileStorageModuleFileId",
  source: "file-storage/models/file",
} satisfies IContentRelationVariant;

export const content = {
  api,
  variants: {
    default: placement,
  },
} satisfies IContentRelation;
