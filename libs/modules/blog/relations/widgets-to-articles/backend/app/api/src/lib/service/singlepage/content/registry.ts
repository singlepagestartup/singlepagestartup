import type { IContentRelation } from "@sps/shared-backend-api";
import { api } from "@sps/blog/relations/widgets-to-articles/sdk/server";

export const content = {
  api,
  variants: {
    default: [
      {
        parent: "blog/models/widget",
        parentKey: "widgetId",
        parentVariants: ["article-overview-linked"],
        childKey: "articleId",
        source: "blog/models/article",
      },
      {
        parent: "blog/models/widget",
        parentKey: "widgetId",
        parentVariants: [
          "article-find-grid",
          "article-find-guides",
          "article-list-default",
        ],
        childKey: "articleId",
        source: "blog/models/article",
        view: "card",
      },
    ],
  },
} satisfies IContentRelation;
