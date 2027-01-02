import { Component as EcommerceModuleOrder } from "../../../../../../../../ecommerce/order";
import type { IComponentProps } from "./interface";
export function Component(props: IComponentProps) {
  return <EcommerceModuleOrder {...props} variant="customer-overview" />;
}
