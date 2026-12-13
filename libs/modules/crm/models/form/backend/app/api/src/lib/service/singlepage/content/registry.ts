import type { IContentModel } from "@sps/shared-backend-api";
import { api } from "@sps/crm/models/form/sdk/server";

export const content = {
  api,
  variants: {
    default: { fields: { title: 2 } },
  },
} satisfies IContentModel;
