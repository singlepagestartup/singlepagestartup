export { type IModel } from "@sps/crm/relations/inputs-to-options/sdk/model";
import { IModel } from "@sps/crm/relations/inputs-to-options/sdk/model";
import type { IModel as IOption } from "@sps/crm/models/option/sdk/model";
import {
  IComponentProps as IParentComponentProps,
  IComponentPropsExtended as IParentComponentPropsExtended,
} from "@sps/shared-frontend-components/singlepage/default/interface";

export const variant = "default" as const;

export interface IComponentProps extends IParentComponentProps<
  IModel,
  typeof variant
> {
  option?: IOption;
}

export interface IComponentPropsExtended extends IParentComponentPropsExtended<
  IModel,
  typeof variant,
  IComponentProps
> {}
