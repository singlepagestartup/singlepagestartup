import type { IComponentProps as IRbacModuleWidgetProps } from "../../../../rbac/widget";

export const variant = "rbac-module-subject-me-authentication-select-method";

export interface ILoginPageProps {
  language?: "en" | "ru";
  variant?: "rbac-module-subject-me-authentication-select-method";
  copy?: Extract<
    IRbacModuleWidgetProps,
    { variant: "subject-me-authentication-select-method-split" }
  >["copy"];
}

export type IComponentVariantProps = ILoginPageProps;

type IVariantInputs = NonNullable<ILoginPageProps>;

export interface IComponentProps extends Omit<IVariantInputs, "variant"> {
  variant?: "rbac-module-subject-me-authentication-select-method";
}

export interface IComponentPropsExtended extends IComponentProps {}
