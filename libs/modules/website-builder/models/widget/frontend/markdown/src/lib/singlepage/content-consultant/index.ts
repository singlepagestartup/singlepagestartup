import type { IContentModelVariant } from "@sps/shared-frontend-api";

export { render } from "./Markdown";

export const policy = {
  fields: { paragraphs: ["title"] },
  leaf: true,
} satisfies IContentModelVariant;
