import type { IContentModelVariant } from "@sps/shared-frontend-api";
import { serviceDetail } from "../service-offers";
import { presentation } from "../projection";

export { render } from "./Markdown";

export const policy = {
  ...presentation,
  children: serviceDetail,
} satisfies IContentModelVariant;
