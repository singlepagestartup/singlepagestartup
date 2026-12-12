export type { IModel } from "@sps/rbac/models/identity/sdk/model";
import type { IModel } from "@sps/rbac/models/identity/sdk/model";
import type {
  IComponentProps as IParentComponentProps,
  IComponentPropsExtended as IParentComponentPropsExtended,
} from "@sps/shared-frontend-components/singlepage/default/interface";
import type { UseFormReturn } from "react-hook-form";

export const variant = "form-field-default" as const;

export interface IComponentProps extends IParentComponentProps<
  IModel,
  typeof variant
> {
  isServer: false;
  form: UseFormReturn<any>;
  field: string;
  type: "text" | "password";
  fill?: boolean;
}

export interface IComponentPropsExtended extends IParentComponentPropsExtended<
  IModel,
  typeof variant,
  IComponentProps
> {}

export type IFormFieldViewProps = Pick<
  IComponentPropsExtended,
  "data" | "variant" | "form" | "field" | "type" | "fill" | "className"
>;
