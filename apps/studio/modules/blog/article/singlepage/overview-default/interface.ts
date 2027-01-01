import type { ReactNode } from "react";
import type { IArticlePreview } from "../card/interface";

export const variant = "overview-default";

export interface ArticleOverviewDefaultProps extends IArticlePreview {
  tags: string[];
  relatedArticles: IArticlePreview[];
  widgets?: ReactNode;
  tagsCard?: ReactNode;
  breadcrumb?: ReactNode;
  navigation?: ReactNode;
  author?: ReactNode;
  commentsContent?: ReactNode;
}

export interface IComponentProps extends Partial<ArticleOverviewDefaultProps> {
  variant?: "overview-default";
}

export interface IComponentPropsExtended extends IComponentProps {}

export interface IContentsProps {
  sections: IArticlePreview["outline"];
}
