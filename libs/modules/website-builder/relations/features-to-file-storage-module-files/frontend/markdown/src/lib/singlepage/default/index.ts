import type { IContentRelationVariant } from "@sps/shared-frontend-api";

export { render } from "./Markdown";

const placement = {
  parent: "website-builder/models/feature",
  parentKey: "featureId",
  parentVariants: [
    "card",
    "default",
    "landing-introduction",
    "preview-scroll",
    "selectable",
  ],
  childKey: "fileStorageModuleFileId",
  source: "file-storage/models/file",
} satisfies IContentRelationVariant;

export const policy = placement;
