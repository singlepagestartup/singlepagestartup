export const variant =
  "rbac-module-subject-me-authentication-registration-split";

export interface IComponentVariantProps {
  variant?: "rbac-module-subject-me-authentication-registration-split";
}

type IVariantInputs = NonNullable<IComponentVariantProps>;

export interface IComponentProps extends Omit<IVariantInputs, "variant"> {
  variant?: "rbac-module-subject-me-authentication-registration-split";
}

export interface IComponentPropsExtended extends IComponentProps {}
