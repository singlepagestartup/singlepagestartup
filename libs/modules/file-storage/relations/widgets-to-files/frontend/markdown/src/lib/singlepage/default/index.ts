import type { IContentRelationVariant } from "@sps/shared-frontend-api";

export { render } from "./Markdown";

export const policy = {
  parent: "file-storage/models/widget",
  parentKey: "widgetId",
  parentVariants: ["default"],
  childKey: "fileId",
  source: "file-storage/models/file",
} satisfies IContentRelationVariant;
