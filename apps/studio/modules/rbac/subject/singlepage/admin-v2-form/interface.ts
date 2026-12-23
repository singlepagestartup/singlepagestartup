export const variant = "admin-v2-form";

export interface IComponentVariantProps {
  id?: string;
  variant?: "admin-v2-form";
}

type IVariantInputs = NonNullable<IComponentVariantProps>;

export interface IComponentProps extends Omit<IVariantInputs, "variant"> {
  variant?: "admin-v2-form";
}

export interface IComponentPropsExtended extends IComponentProps {
  subject: {
    id: string;
    identityId: string;
    email: string;
    roleId: string;
    role: string;
  };
}
