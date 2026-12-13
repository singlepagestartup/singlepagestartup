import type { IContentModelVariant } from "@sps/shared-frontend-api";

export { render } from "./Markdown";

export const policy = {
  routeChild: "ecommerce/models/store",
} satisfies IContentModelVariant;
