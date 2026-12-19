import type { IContentModelVariant } from "@sps/shared-frontend-api";
import { publishAttributes } from "../attributes";
import { card, fields } from "../projection";

export { render } from "./Markdown";

export const policy = {
  fields: {
    ...fields,
    paragraphs: ["shortDescription", "description", "attributes"],
    status: { en: "Sold", ru: "Продано" },
  },
  card: {
    ...card,
    paragraphs: ["shortDescription"],
    status: { en: "Sold", ru: "Продано" },
  },
  project: publishAttributes,
} satisfies IContentModelVariant;
