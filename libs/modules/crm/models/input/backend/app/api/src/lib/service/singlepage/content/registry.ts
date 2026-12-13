import type { IContentModel } from "@sps/shared-backend-api";
import { api } from "@sps/crm/models/input/sdk/server";

const input = {
  fields: { title: 4, titleField: "label", paragraphs: ["placeholder"] },
} as const;

export const content = {
  api,
  variants: {
    default: {},
    "text-default": input,
    "textarea-default": input,
    "select-option-default": input,
  },
} satisfies IContentModel;
