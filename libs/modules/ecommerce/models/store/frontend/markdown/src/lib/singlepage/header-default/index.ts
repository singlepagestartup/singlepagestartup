import type { IContentModelVariant } from "@sps/shared-frontend-api";
import { storefront } from "../projection";

export { render } from "./Markdown";

export const policy = {
  fields: storefront.fields,
} satisfies IContentModelVariant;
