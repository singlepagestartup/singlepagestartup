import type { IModel } from "@sps/blog/relations/articles-to-file-storage-module-files/sdk/model";
import type {
  IComponentProps as IDefaultProps,
  IComponentPropsExtended as IDefaultPropsExtended,
} from "@sps/shared-frontend-components/singlepage/default/interface";

export const variant = "private" as const;

export interface IComponentProps extends IDefaultProps<
  IModel,
  typeof variant
> {}

export interface IComponentPropsExtended extends IDefaultPropsExtended<
  IModel,
  typeof variant,
  IComponentProps
> {}
