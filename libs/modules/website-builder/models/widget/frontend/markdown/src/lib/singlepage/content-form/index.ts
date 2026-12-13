import type { IContentModelVariant } from "@sps/shared-frontend-api";

export { render } from "./Markdown";

export const policy = {
  fields: { title: 1, paragraphs: ["description"] },
  leaf: true,
} satisfies IContentModelVariant;
