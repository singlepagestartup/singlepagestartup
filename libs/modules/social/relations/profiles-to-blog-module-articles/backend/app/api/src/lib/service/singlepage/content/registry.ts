import type { IContentRelation } from "@sps/shared-backend-api";
import { api } from "@sps/social/relations/profiles-to-blog-module-articles/sdk/server";

export const content = {
  api,
  variants: {
    default: {
      parent: "social/models/profile",
      parentKey: "profileId",
      view: "card",
      childKey: "blogModuleArticleId",
      source: "blog/models/article",
    },
  },
} satisfies IContentRelation;
