import type { IContentModelVariant } from "@sps/shared-frontend-api";
import { serviceList } from "../service-offers";
import { presentation } from "../projection";

export { render } from "./Markdown";

export const policy = {
  ...presentation,
  children: serviceList,
} satisfies IContentModelVariant;
