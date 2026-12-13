import type { IContentModelVariant } from "@sps/shared-frontend-api";
import { authorSource } from "@sps/social/models/profile/frontend/markdown";

export { render } from "./Markdown";

export const policy = {
  requiresChild: "website-builder/models/widget",
  routeChild: authorSource,
} satisfies IContentModelVariant;
