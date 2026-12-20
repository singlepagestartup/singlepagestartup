import type { ISpsComponentBase } from "@sps/ui-adapter";
import type { IModel } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents-to-stores-to-products-to-attributes/sdk/model";

export const variant = "admin-v2-form" as const;

export interface IComponentProps extends ISpsComponentBase {
  variant: typeof variant;
  data?: Partial<IModel>;
}

export interface IComponentPropsExtended extends IComponentProps {}
