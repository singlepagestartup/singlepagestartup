import type { IContentModelVariant } from "@sps/shared-frontend-api";
import { authorSource } from "@sps/social/models/profile/frontend/markdown";

export { render } from "./Markdown";

export const policy = {
  fields: { title: 2, paragraphs: ["description"] },
  routeChild: authorSource,
} satisfies IContentModelVariant;
