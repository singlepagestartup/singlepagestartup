import type { IContentRelation } from "@sps/shared-backend-api";
import { api } from "@sps/crm/relations/steps-to-inputs/sdk/server";

export const content = {
  api,
  variants: {
    default: {
      parent: "crm/models/step",
      parentKey: "stepId",
      childKey: "inputId",
      source: "crm/models/input",
    },
  },
} satisfies IContentRelation;
