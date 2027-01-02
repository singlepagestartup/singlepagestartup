export const variant = "rbac-module-subject-me-ecommerce-module-order-checkout";

export interface IComponentVariantProps {
  language?: "en" | "ru";
  orderId?: string;
  cartQuantity?: number;
  variant?: "rbac-module-subject-me-ecommerce-module-order-checkout";
}

type IVariantInputs = NonNullable<IComponentVariantProps>;

export interface IComponentProps extends Omit<IVariantInputs, "variant"> {
  variant?: "rbac-module-subject-me-ecommerce-module-order-checkout";
}

export interface IComponentPropsExtended extends IComponentProps {}
