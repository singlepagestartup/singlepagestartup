import type { IRegistrationPreview } from "../default/interface";

export const variant =
  "me-authentication-email-and-password-registration-form-card";

export interface IRegisterCopy {
  title: string;
  description: string[];
  successDescription: string[];
  labels: Record<string, string>;
}

export interface IRegisterProps {
  variant?: "me-authentication-email-and-password-registration-form-card";
  language?: "en" | "ru";
  copy?: IRegisterCopy;
  preview?: IRegistrationPreview;
}

export interface IRegisterErrors {
  email?: string;
  password?: string;
  repeatedPassword?: string;
}

type IVariantInputs = NonNullable<IRegisterProps>;

export interface IComponentProps extends Omit<IVariantInputs, "variant"> {
  variant?: "me-authentication-email-and-password-registration-form-card";
}

export interface IComponentPropsExtended extends IComponentProps {}
