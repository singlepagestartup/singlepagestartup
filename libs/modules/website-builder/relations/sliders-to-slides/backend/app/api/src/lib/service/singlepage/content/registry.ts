import type { IContentRelation } from "@sps/shared-backend-api";
import { api } from "@sps/website-builder/relations/sliders-to-slides/sdk/server";

export const content = {
  api,
  variants: {
    default: {
      parent: "website-builder/models/slider",
      parentKey: "sliderId",
      childKey: "slideId",
      source: "website-builder/models/slide",
    },
  },
} satisfies IContentRelation;
