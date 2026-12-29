export type { IModel } from "@sps/notification/models/notification/sdk/model";
import type { IModel } from "@sps/notification/models/notification/sdk/model";
import type {
  IComponentProps as IParentComponentProps,
  IComponentPropsExtended as IParentComponentPropsExtended,
} from "@sps/shared-frontend-components/singlepage/find-by-id/interface";

export const variant = "find-by-id" as const;

export interface IComponentProps extends IParentComponentProps<
  IModel,
  typeof variant
> {}

export interface IComponentPropsExtended extends IParentComponentPropsExtended<
  IModel,
  typeof variant
> {}
