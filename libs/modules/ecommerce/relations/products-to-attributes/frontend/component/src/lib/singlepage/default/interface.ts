export { type IModel } from "@sps/ecommerce/relations/products-to-attributes/sdk/model";
import { IModel } from "@sps/ecommerce/relations/products-to-attributes/sdk/model";
import type { IModel as IAttributeKey } from "@sps/ecommerce/models/attribute-key/sdk/model";
import {
  IComponentProps as IParentComponentProps,
  IComponentPropsExtended as IParentComponentPropsExtended,
} from "@sps/shared-frontend-components/singlepage/default/interface";

export const variant = "default" as const;

export interface IComponentProps extends IParentComponentProps<
  IModel,
  typeof variant
> {
  attributeField: string;
  attributeType?: IAttributeKey["type"];
  maximumFractionDigits?: number;
}

export interface IComponentPropsExtended extends IParentComponentPropsExtended<
  IModel,
  typeof variant,
  IComponentProps
> {}
