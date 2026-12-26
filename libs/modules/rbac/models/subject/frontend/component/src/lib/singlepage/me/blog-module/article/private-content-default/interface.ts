import type { ISpsComponentBase } from "@sps/ui-adapter";
import type { IModel as IBlogModuleArticle } from "@sps/blog/models/article/sdk/model";
import type { ReactNode } from "react";
export const variant =
  "me-blog-module-article-private-content-default" as const;
export interface IComponentProps extends ISpsComponentBase {
  variant: typeof variant;
  blogModuleArticle: IBlogModuleArticle;
  orderIndex?: number;
  inlineIndices?: number[];
}
export interface IClientProps extends IComponentProps {
  /** Guest-readable placements already present on the cached page. */
  renderedIds?: string[];
}
export interface IComponentPropsExtended {
  language: string;
  loading: boolean;
  files: ReactNode;
  widgets: ReactNode;
}
