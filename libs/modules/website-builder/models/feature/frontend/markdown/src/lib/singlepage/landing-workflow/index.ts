import type { IContentModelVariant } from "@sps/shared-frontend-api";

export { render } from "./Markdown";

export const policy = {
  fields: { title: 2, paragraphs: ["description", "subtitle"] },
} satisfies IContentModelVariant;
