export { type IModel } from "@sps/ecommerce/models/product/sdk/model";
import { IModel } from "@sps/ecommerce/models/product/sdk/model";
import {
  IComponentProps as IParentComponentProps,
  IComponentPropsExtended as IParentComponentPropsExtended,
} from "@sps/shared-frontend-components/singlepage/default/interface";
import type { IModel as IBillingModuleCurrency } from "@sps/billing/models/currency/sdk/model";
import type { IModel as IAttribute } from "@sps/ecommerce/models/attribute/sdk/model";

export const variant = "price-default" as const;

export interface IPriceAttributeProps extends Pick<
  IComponentProps,
  "language" | "isServer" | "variant"
> {
  attribute: IAttribute;
  billingModuleCurrencyId: string;
}

export interface IComponentProps extends IParentComponentProps<
  IModel,
  typeof variant
> {
  billingModuleCurrencyId?: IBillingModuleCurrency["id"];
  /** Store quotes supply this object even when no price can be calculated. */
  calculatedPrice?: ICalculatedPrice;
}

export interface ICalculatedPrice {
  amount?: string;
  currencySymbol?: string;
  intervalLabel?: string;
  status: "pending" | "selection-required" | "unavailable" | "ready";
  issues?: { id: string; message: string }[];
}

export interface IComponentPropsExtended extends IParentComponentPropsExtended<
  IModel,
  typeof variant,
  IComponentProps
> {}
