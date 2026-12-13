import type { IContentRelationVariant } from "@sps/shared-frontend-api";

export { render } from "./Markdown";

export const policy = [
  {
    parent: "social/models/profile",
    parentKey: "profileId",
    view: "card",
    childKey: "blogModuleArticleId",
    source: "blog/models/article",
  },
  {
    parent: "blog/models/article",
    parentKey: "blogModuleArticleId",
    view: "link",
    childKey: "profileId",
    source: "social/models/profile",
  },
] satisfies readonly IContentRelationVariant[];
