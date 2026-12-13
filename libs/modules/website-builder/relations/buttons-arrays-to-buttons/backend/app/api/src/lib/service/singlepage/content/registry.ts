import type { IContentRelation } from "@sps/shared-backend-api";
import { api } from "@sps/website-builder/relations/buttons-arrays-to-buttons/sdk/server";

export const content = {
  api,
  variants: {
    default: {
      parent: "website-builder/models/buttons-array",
      parentKey: "buttonsArrayId",
      childKey: "buttonId",
      source: "website-builder/models/button",
    },
  },
} satisfies IContentRelation;
