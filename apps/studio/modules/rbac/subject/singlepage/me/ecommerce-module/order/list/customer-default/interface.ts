import type { IComponentProps as OrderProps } from "../../../../../../../../ecommerce/order";
export type { IOrder } from "../../../../../../../../ecommerce/order";

export const variant =
  "me-ecommerce-module-order-list-customer-default" as const;
export interface IComponentProps extends Omit<
  Extract<OrderProps, { variant: "customer-list" }>,
  "variant"
> {
  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}
