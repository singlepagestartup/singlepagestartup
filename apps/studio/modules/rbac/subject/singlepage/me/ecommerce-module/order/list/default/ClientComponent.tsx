import { Component as EcommerceModuleOrder } from "../../../../../../../../ecommerce/order";
import type { IComponentProps } from "./interface";
import { purchaseOrders } from "./purchases";
export function Component({
  language = "ru",
  empty,
  orderHrefs,
}: IComponentProps) {
  return (
    <EcommerceModuleOrder
      variant="customer-purchases"
      orders={empty ? [] : purchaseOrders(language)}
      language={language}
      orderHrefs={orderHrefs}
    />
  );
}
