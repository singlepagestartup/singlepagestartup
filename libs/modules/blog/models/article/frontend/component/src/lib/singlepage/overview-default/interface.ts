import type { ReactNode } from "react";
import type { ISpsComponentBase } from "@sps/ui-adapter";
export { type IModel } from "@sps/blog/models/article/sdk/model";
import type { IModel } from "@sps/blog/models/article/sdk/model";
import {
  IComponentProps as IParentComponentProps,
  IComponentPropsExtended as IParentComponentPropsExtended,
} from "@sps/shared-frontend-components/singlepage/default/interface";

export const variant = "overview-default" as const;

export interface IArticleDraft {
  title: Record<string, string | undefined>;
  subtitle: Record<string, string | undefined>;
  description: Record<string, string | undefined>;
}

/** Unpublished content is a view input, without a persisted model or SDK read. */
interface IDraftComponentProps extends ISpsComponentBase, IArticleSlots {
  variant: typeof variant;
  dataSource: "draft";
  isServer: false;
  draft: IArticleDraft;
  cover?: ReactNode;
  downloads?: Record<string, ReactNode>;
  resolvePhotoSrc?: (src: string) => string | undefined;
}

interface IArticleSlots {
  author?: ReactNode;
  authorCard?: ReactNode;
  navigation?: ReactNode;
  articleWidgets?: ReactNode;
  protectedBlocks?: Record<number, ReactNode>;
  commentsContent?: ReactNode;
}

interface IRecordComponentProps
  extends IParentComponentProps<IModel, typeof variant>, IArticleSlots {}

export type IComponentProps = IRecordComponentProps | IDraftComponentProps;
export type IComponentPropsExtended =
  | IParentComponentPropsExtended<IModel, typeof variant, IRecordComponentProps>
  | IDraftComponentProps;

export interface IClientComponentProps {
  preview?: boolean;
  articleId?: string;
  variant: typeof variant;
  language: string;
  title: string;
  className?: string;
  dateTime?: string;
  dateLabel?: string;
  categories: ReactNode;
  subtitle?: ReactNode;
  author?: ReactNode;
  authorCard?: ReactNode;
  media: ReactNode;
  body?: ReactNode;
  content?: ReactNode;
  publicContent?: ReactNode;
  navigation?: ReactNode;
  commentsContent?: ReactNode;
}

export interface IArticleHeading {
  id: string;
  title: string;
  target: HTMLElement;
}
