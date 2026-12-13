import type { IContentRelation } from "@sps/shared-backend-api";
import { api } from "@sps/crm/relations/inputs-to-options/sdk/server";

export const content = {
  api,
  variants: {
    default: {
      parent: "crm/models/input",
      parentKey: "inputId",
      parentVariants: ["select-option-default"],
      childKey: "optionId",
      source: "crm/models/option",
    },
  },
} satisfies IContentRelation;
