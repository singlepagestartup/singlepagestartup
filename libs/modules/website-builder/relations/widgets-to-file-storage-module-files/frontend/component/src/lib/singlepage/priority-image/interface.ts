export type { IModel } from "@sps/website-builder/relations/widgets-to-file-storage-module-files/sdk/model";
import type { IModel } from "@sps/website-builder/relations/widgets-to-file-storage-module-files/sdk/model";
import type {
  IComponentProps as IParentComponentProps,
  IComponentPropsExtended as IParentComponentPropsExtended,
} from "@sps/shared-frontend-components/singlepage/default/interface";

export const variant = "priority-image" as const;

export interface IComponentProps extends IParentComponentProps<
  IModel,
  typeof variant
> {}

export interface IComponentPropsExtended extends IParentComponentPropsExtended<
  IModel,
  typeof variant,
  IComponentProps
> {}
