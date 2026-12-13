import type { IContentModelVariant } from "@sps/shared-frontend-api";

export { render } from "./Markdown";

export const policy = {
  fields: { title: 3, paragraphs: ["subtitle", "description"] },
} satisfies IContentModelVariant;
