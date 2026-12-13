import type { IContentModelVariant } from "@sps/shared-frontend-api";
import { presentation } from "../projection";

export { render } from "./Markdown";

export const policy = {
  ...presentation,
  routeChild: "ecommerce/models/category",
} satisfies IContentModelVariant;
