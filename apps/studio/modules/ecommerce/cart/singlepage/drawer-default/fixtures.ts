import type { CartDrawerDefaultProps } from "./interface";
import { defaultCartItems } from "../../shared";

export const defaultCartDrawerDefaultProps: CartDrawerDefaultProps = {
  items: defaultCartItems,
  isOpen: true,
  checkoutHref:
    "/?path=/story/modules-host-models-page-singlepage-rbac-module-subject-me-ecommerce-module-order-checkout--default",
  productsHref:
    "/?path=/story/modules-host-models-page-singlepage-ecommerce-module-product-find--default",
};
