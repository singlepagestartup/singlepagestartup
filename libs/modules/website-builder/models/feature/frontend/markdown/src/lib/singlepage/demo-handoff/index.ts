import type { IContentModelVariant } from "@sps/shared-frontend-api";

export { render } from "./Markdown";

export const policy = {
  fields: { title: 4, paragraphs: ["subtitle", "description"] },
} satisfies IContentModelVariant;
