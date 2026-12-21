import type { ISpsComponentBase } from "@sps/ui-adapter";
import type { IModel } from "@sps/ecommerce/relations/stores-to-billing-module-wallets-to-billing-module-transactions/sdk/model";

export const variant = "admin-v2-form" as const;

export interface IComponentProps extends ISpsComponentBase {
  variant: typeof variant;
  data?: Partial<IModel>;
}

export interface IComponentPropsExtended extends IComponentProps {}
