import type { IModel } from "@sps/billing/models/transaction/sdk/model";
import type {
  IComponentProps as IParentComponentProps,
  IComponentPropsExtended as IParentComponentPropsExtended,
} from "@sps/shared-frontend-components/singlepage/admin-v2/select-input/interface";
export const variant = "admin-v2-select-input" as const;
export interface IComponentProps extends IParentComponentProps<
  IModel,
  typeof variant
> {}
export interface IComponentPropsExtended extends IParentComponentPropsExtended<
  IModel,
  typeof variant,
  IComponentProps
> {}
