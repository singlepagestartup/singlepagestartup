import type { IContentModel } from "@sps/shared-backend-api";
import { api } from "@sps/crm/models/widget/sdk/server";

export const content = {
  api,
  variants: {
    "form-list-default": { fields: { title: 2, paragraphs: ["description"] } },
  },
} satisfies IContentModel;
