import type { IContentModelVariant } from "@sps/shared-frontend-api";
import { authorDirectoryPath } from "@sps/social/models/profile/sdk/model";

export { render } from "./Markdown";

export const policy = {
  fields: { title: 1, paragraphs: ["subtitle", "description"] },
  card: {
    link: { path: authorDirectoryPath, segmentField: "id" },
    paragraphs: ["subtitle", "description"],
  },
  link: { link: { path: authorDirectoryPath, segmentField: "id" } },
} satisfies IContentModelVariant;
