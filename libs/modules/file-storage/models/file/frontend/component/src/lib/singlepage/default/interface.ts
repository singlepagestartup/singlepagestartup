export { type IModel } from "@sps/file-storage/models/file/sdk/model";
import type { ReactNode } from "react";
import { IModel } from "@sps/file-storage/models/file/sdk/model";
import {
  IComponentProps as IParentComponentProps,
  IComponentPropsExtended as IParentComponentPropsExtended,
} from "@sps/shared-frontend-components/singlepage/default/interface";

export const variant = "default" as const;

export interface IComponentProps extends IParentComponentProps<
  IModel,
  typeof variant
> {
  containerClassName?: string;
  prioritizeImage?: boolean;
}

export interface IComponentPropsExtended extends IParentComponentPropsExtended<
  IModel,
  typeof variant,
  IComponentProps
> {}

export interface IClientComponentProps {
  data: IModel;
  language: string;
  className?: string;
  containerClassName?: string;
  publicMedia: ReactNode;
}
