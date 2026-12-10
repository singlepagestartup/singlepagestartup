export { type IModel } from "@sps/ecommerce/relations/stores-to-products-to-stores-to-products/sdk/model";
import { IModel } from "@sps/ecommerce/relations/stores-to-products-to-stores-to-products/sdk/model";
import {
  IComponentProps as IParentComponentProps,
  IComponentPropsExtended as IParentComponentPropsExtended,
} from "@sps/shared-frontend-components/singlepage/admin/select-input/interface";

export const variant = "admin-select-input" as const;

export interface IComponentProps extends IParentComponentProps<
  IModel,
  typeof variant
> {}

export interface IComponentPropsExtended extends IParentComponentPropsExtended<
  IModel,
  typeof variant,
  IComponentProps
> {}
