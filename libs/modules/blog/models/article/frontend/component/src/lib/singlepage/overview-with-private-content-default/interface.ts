import type { ReactNode } from "react";
export { type IModel } from "@sps/blog/models/article/sdk/model";
import { IModel } from "@sps/blog/models/article/sdk/model";
import {
  IComponentProps as IParentComponentProps,
  IComponentPropsExtended as IParentComponentPropsExtended,
} from "@sps/shared-frontend-components/singlepage/default/interface";

export const variant = "overview-with-private-content-default" as const;

export interface IComponentProps extends IParentComponentProps<
  IModel,
  typeof variant
> {
  author?: ReactNode;
  authorCard?: ReactNode;
  navigation?: ReactNode;
  articleWidgets?: ReactNode;
  protectedBlocks?: Record<number, ReactNode>;
  commentsContent?: ReactNode;
}

export interface IComponentPropsExtended extends IParentComponentPropsExtended<
  IModel,
  typeof variant,
  IComponentProps
> {}
