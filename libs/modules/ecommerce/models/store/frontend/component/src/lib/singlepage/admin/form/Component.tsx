import { IComponentPropsExtended } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(props: IComponentPropsExtended) {
  return (
    <ClientComponent
      storesToBillingModuleWallets={props.storesToBillingModuleWallets}
      storesToAttributes={props.storesToAttributes}
      storesToProducts={props.storesToProducts}
      storesToOrders={props.storesToOrders}
      variant={props.variant}
      id={props.id}
      data={props.data}
      className={props.className}
      language={props.language}
      isServer={props.isServer}
    />
  );
}
