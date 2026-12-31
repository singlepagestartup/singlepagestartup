import type { IComponentProps as IRbacModuleWidgetProps } from "../../../../rbac/widget";

export const variant =
  "rbac-module-subject-me-authentication-select-method-split";

export interface ILoginPageProps {
  language?: "en" | "ru";
  loggedOut?: boolean;
  variant?: "rbac-module-subject-me-authentication-select-method-split";
  copy?: Extract<
    IRbacModuleWidgetProps,
    { variant: "subject-me-authentication-select-method-split" }
  >["copy"];
}

type IVariantInputs = NonNullable<ILoginPageProps>;

export interface IComponentProps extends Omit<IVariantInputs, "variant"> {
  variant?: "rbac-module-subject-me-authentication-select-method-split";
}

export interface IComponentPropsExtended extends IComponentProps {}
