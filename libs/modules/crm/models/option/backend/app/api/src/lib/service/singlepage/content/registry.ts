import type { IContentModel } from "@sps/shared-backend-api";
import { api } from "@sps/crm/models/option/sdk/server";

export const content = {
  api,
  variants: {
    default: { fields: { title: 5 } },
  },
} satisfies IContentModel;
