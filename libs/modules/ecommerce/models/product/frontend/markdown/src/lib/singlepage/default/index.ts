import type { IContentModelVariant } from "@sps/shared-frontend-api";
import {
  publishAttributePrices,
  publishProductAttributes,
} from "../attributes";
import { card, fields } from "../projection";

export { render } from "./Markdown";

export const policy = {
  fields,
  card: { ...card, project: publishAttributePrices },
  project: publishProductAttributes,
} satisfies IContentModelVariant;
