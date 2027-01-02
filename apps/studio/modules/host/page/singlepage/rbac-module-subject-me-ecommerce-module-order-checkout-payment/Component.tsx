import { variant, type IComponentProps } from "./interface";
export type { IComponentVariantProps } from "./interface";
import { CheckoutPage } from "../shared/CheckoutPage";

export function EcommerceOrderCheckoutPaymentDefault({
  language = "en",
  orderId,
  cartQuantity,
}: IComponentProps = {}) {
  return (
    <CheckoutPage
      step="payment"
      language={language}
      orderId={orderId}
      cartQuantity={cartQuantity}
      variant={variant}
    />
  );
}
