import type { ArticleContentAccess } from "../../../../blog/article";

export const variant = "blog-module-article-slug";

export interface IComponentProps {
  variant?: typeof variant;
  articleSlug?: string;
  access?: ArticleContentAccess;
}

export interface IComponentPropsExtended extends IComponentProps {}
