export { Component } from "./Component";
export type { IComponentProps } from "./interface";

export type { ArticleOverviewDefaultProps } from "./interface";

export { defaultArticleOverviewDefaultProps } from "./singlepage/overview-default/Component";

export { Skeleton } from "./Skeleton";
export type { ISkeletonProps } from "./interface";

export type { ArticleContentAccess } from "./singlepage/private-content-default/interface";

export type { ArticleCardProps } from "./singlepage/card/interface";
export type { IArticlePreview } from "./singlepage/card/interface";
export { frameworkArticlePreviews } from "./singlepage/card/Component";
export type { ArticleFeaturedProps } from "./singlepage/featured/interface";
export { defaultArticleFeaturedProps } from "./singlepage/featured/Component";

export type { IPublication } from "./singlepage/publication-editor/interface";

export {
  articles,
  author,
  type IArticle,
} from "./singlepage/publication-list/fixtures";
