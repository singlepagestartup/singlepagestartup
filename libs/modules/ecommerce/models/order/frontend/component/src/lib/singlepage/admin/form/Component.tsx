import { IComponentPropsExtended } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(props: IComponentPropsExtended) {
  return (
    <ClientComponent
      ordersToProducts={props.ordersToProducts}
      ordersToBillingModulePaymentIntents={
        props.ordersToBillingModulePaymentIntents
      }
      ordersToBillingModuleCurrencies={props.ordersToBillingModuleCurrencies}
      ordersToFileStorageModuleFiles={props.ordersToFileStorageModuleFiles}
      variant={props.variant}
      id={props.id}
      data={props.data}
      className={props.className}
      language={props.language}
      isServer={props.isServer}
    />
  );
}
