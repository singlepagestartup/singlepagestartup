import type { IContentRelation } from "@sps/shared-backend-api";
import { api } from "@sps/website-builder/relations/slides-to-buttons-arrays/sdk/server";

export const content = {
  api,
  variants: {
    default: {
      parent: "website-builder/models/slide",
      parentKey: "slideId",
      childKey: "buttonsArrayId",
      source: "website-builder/models/buttons-array",
    },
  },
} satisfies IContentRelation;
