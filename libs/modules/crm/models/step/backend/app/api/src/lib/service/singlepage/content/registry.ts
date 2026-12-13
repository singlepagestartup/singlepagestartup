import type { IContentModel } from "@sps/shared-backend-api";
import { api } from "@sps/crm/models/step/sdk/server";

export const content = {
  api,
  variants: {
    default: { fields: { title: 3, paragraphs: ["subtitle", "description"] } },
  },
} satisfies IContentModel;
