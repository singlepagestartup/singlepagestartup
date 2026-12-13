import type { IContentRelation } from "@sps/shared-backend-api";
import { api } from "@sps/website-builder/relations/features-to-buttons-arrays/sdk/server";

export const content = {
  api,
  variants: {
    default: {
      parent: "website-builder/models/feature",
      parentKey: "featureId",
      childKey: "buttonsArrayId",
      source: "website-builder/models/buttons-array",
    },
  },
} satisfies IContentRelation;
