import type { IComponentProps as CheckoutProps } from "../../../me/ecommerce-module/product/checkout-default/interface";

export const variant = "ecommerce-module-order-create-default" as const;

export interface IComponentProps {
  variant?: typeof variant;
  language?: "ru" | "en";
  walletHref?: string;
  linkTarget?: "_self" | "_top";
  cart?: CheckoutProps["cart"];
  empty?: boolean;
  unavailable?: boolean;
  longValues?: boolean;
  allowedProviders?: CheckoutProps["methods"];
}
export interface IComponentPropsExtended extends IComponentProps {
  walletHref: string;
  linkTarget: "_self" | "_top";
}
