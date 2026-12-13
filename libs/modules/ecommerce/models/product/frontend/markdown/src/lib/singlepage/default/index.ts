import type { IContentModelVariant } from "@sps/shared-frontend-api";
import { publishAttributes } from "../attributes";
import { card, fields } from "../projection";

export { render } from "./Markdown";

export const policy = {
  fields,
  card,
  project: publishAttributes,
} satisfies IContentModelVariant;
