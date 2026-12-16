import type { IModel } from "@sps/blog/relations/articles-to-file-storage-module-files/sdk/model";
import type { IComponentProps as IDefaultProps } from "@sps/shared-frontend-components/singlepage/default/interface";

export const variant = "private" as const;

export interface IComponentProps extends IDefaultProps<
  IModel,
  typeof variant
> {}
