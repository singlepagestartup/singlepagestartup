import type { IContentModel } from "@sps/shared-backend-api";
import { api } from "@sps/social/models/widget/sdk/server";
import {
  authors,
  authorSource,
} from "@sps/social/models/profile/backend/app/api/src/lib/service/singlepage/content/registry";

export const content = {
  api,
  variants: {
    "author-list-default": {
      requiresChild: "website-builder/models/widget",
      children: authors,
    },
    "author-overview-default": {
      requiresChild: "website-builder/models/widget",
      routeChild: authorSource,
    },
  },
} satisfies IContentModel;
