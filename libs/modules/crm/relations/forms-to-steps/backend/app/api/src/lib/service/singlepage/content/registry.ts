import type { IContentRelation } from "@sps/shared-backend-api";
import { api } from "@sps/crm/relations/forms-to-steps/sdk/server";

export const content = {
  api,
  variants: {
    default: {
      parent: "crm/models/form",
      parentKey: "formId",
      childKey: "stepId",
      source: "crm/models/step",
    },
  },
} satisfies IContentRelation;
