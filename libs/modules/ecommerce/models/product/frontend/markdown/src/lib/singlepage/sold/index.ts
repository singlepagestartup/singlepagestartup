import type { IContentModelVariant } from "@sps/shared-frontend-api";
import { publishAttributes } from "../attributes";
import { card, fields } from "../projection";

export { render } from "./Markdown";

export const policy = {
  fields: {
    ...fields,
    status: { en: "Sold", ru: "Продано" },
  },
  card: { ...card, status: { en: "Sold", ru: "Продано" } },
  project: publishAttributes,
} satisfies IContentModelVariant;
