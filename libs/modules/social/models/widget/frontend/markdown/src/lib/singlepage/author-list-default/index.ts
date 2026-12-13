import type { IContentModelVariant } from "@sps/shared-frontend-api";
import { authors } from "@sps/social/models/profile/frontend/markdown";

export { render } from "./Markdown";

export const policy = {
  requiresChild: "website-builder/models/widget",
  children: authors,
} satisfies IContentModelVariant;
