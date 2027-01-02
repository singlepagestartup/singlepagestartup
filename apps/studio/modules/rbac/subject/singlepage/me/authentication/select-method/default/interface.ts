export const variant = "me-authentication-select-method-default";

export type TAuthenticationMethod =
  "email-and-password" | "ethereum-virtual-machine" | "oauth";

export interface IAccountRecovery {
  method: "password" | "google";
  email?: string;
  recoveryHref?: string;
  returnHref?: string;
}

export interface ISelectMethodProps {
  variant?: "me-authentication-select-method-default";
  language?: "ru" | "en";
  initialMethod?: TAuthenticationMethod;
  recovery?: IAccountRecovery;

  onSuccess?: (email: string) => void;
}

type IVariantInputs = NonNullable<ISelectMethodProps>;

export interface IComponentProps extends Omit<IVariantInputs, "variant"> {
  variant?: "me-authentication-select-method-default";
}

export interface IComponentPropsExtended extends IComponentProps {}
