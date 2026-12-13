import type { IContentRelationVariant } from "@sps/shared-frontend-api";

export { render } from "./Markdown";

const placement = {
  parent: "website-builder/models/widget",
  parentKey: "widgetId",
  parentVariants: [
    "content-authentication-default",
    "content-default",
    "content-feature-split",
    "content-feature-split-reverse",
    "content-hero",
  ],
  childKey: "fileStorageModuleFileId",
  source: "file-storage/models/file",
} satisfies IContentRelationVariant;

export const policy = placement;
