import type {
  IContentRelation,
  IContentRelationVariant,
} from "@sps/shared-backend-api";
import { api } from "@sps/website-builder/relations/widgets-to-file-storage-module-files/sdk/server";

const placement = {
  parent: "website-builder/models/widget",
  parentKey: "widgetId",
  parentVariants: [
    "content-default",
    "content-feature-split",
    "content-feature-split-reverse",
    "content-hero",
  ],
  childKey: "fileStorageModuleFileId",
  source: "file-storage/models/file",
} satisfies IContentRelationVariant;

export const content = {
  api,
  variants: {
    default: placement,
    "priority-image": placement,
  },
} satisfies IContentRelation;
