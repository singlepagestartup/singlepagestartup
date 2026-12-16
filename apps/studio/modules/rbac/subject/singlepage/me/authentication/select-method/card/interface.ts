import type { ILoginProps } from "../../email-and-password/authentication-form/card";
import type { IAccountRecovery } from "../default/interface";

export const variant = "me-authentication-select-method-card";

export interface ISelectMethodCardProps extends Omit<ILoginProps, "variant"> {
  variant?: typeof variant;
  recovery?: IAccountRecovery;
}

type IVariantInputs = NonNullable<ISelectMethodCardProps>;

export interface IComponentProps extends Omit<IVariantInputs, "variant"> {
  variant?: "me-authentication-select-method-card";
}

export interface IComponentPropsExtended extends IComponentProps {}
