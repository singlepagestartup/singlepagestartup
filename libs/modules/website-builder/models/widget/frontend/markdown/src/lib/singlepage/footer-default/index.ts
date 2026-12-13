import type { IContentModelVariant } from "@sps/shared-frontend-api";

export { render } from "./Markdown";

export const policy = {
  fields: { paragraphs: ["description", "subtitle"] },
} satisfies IContentModelVariant;
