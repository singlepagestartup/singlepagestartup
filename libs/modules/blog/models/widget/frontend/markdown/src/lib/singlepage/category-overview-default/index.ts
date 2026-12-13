import type { IContentModelVariant } from "@sps/shared-frontend-api";

export { render } from "./Markdown";

export const policy = {
  routeChild: "blog/models/category",
} satisfies IContentModelVariant;
