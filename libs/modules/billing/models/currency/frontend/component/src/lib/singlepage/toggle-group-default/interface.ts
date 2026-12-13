export type { IModel } from "@sps/billing/models/currency/sdk/model";
import type { IModel } from "@sps/billing/models/currency/sdk/model";
import type { IComponentProps as IParentComponentProps } from "@sps/shared-frontend-components/singlepage/find/interface";
import type { ReactNode } from "react";
import type { UseFormReturn } from "react-hook-form";

export const variant = "toggle-group-default" as const;

export interface IComponentProps extends Omit<
  IParentComponentProps<IModel, typeof variant>,
  "children" | "set"
> {
  children?: ReactNode;
  formFieldName: string;
  form: UseFormReturn<any>;
  label?: string;
  renderField?: keyof IModel;
}

export interface IComponentPropsExtended extends IComponentProps {
  data: IModel[];
}

export interface IClientComponentProps extends Pick<
  IComponentPropsExtended,
  "variant" | "className" | "form" | "formFieldName" | "label" | "data"
> {}
