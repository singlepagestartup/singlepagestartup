import type { IComponentProps as OrderProps } from "../../../../../../../../ecommerce/order";

export const variant =
  "me-ecommerce-module-order-detail-customer-default" as const;
export interface IComponentProps extends Omit<
  Extract<OrderProps, { variant: "customer-overview" }>,
  "variant"
> {
  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}
