export const variant = "me-ecommerce-module-order-list";

export type IRepeatState =
  "idle" | "confirmation" | "pending" | "success" | "error";

export interface IOrder {
  id: string;
  date: string;
  total: string;
  status: string;
  canRepeatPayment?: boolean;
}

export interface ISubjectOrderListProps {
  variant?: "me-ecommerce-module-order-list";
  empty?: boolean;
  repeatState?: IRepeatState;
  repeatOutcome?: "success" | "error";
}

type IVariantInputs = NonNullable<ISubjectOrderListProps>;

export interface IComponentProps extends Omit<IVariantInputs, "variant"> {
  variant?: "me-ecommerce-module-order-list";
}

export interface IComponentPropsExtended extends IComponentProps {}
