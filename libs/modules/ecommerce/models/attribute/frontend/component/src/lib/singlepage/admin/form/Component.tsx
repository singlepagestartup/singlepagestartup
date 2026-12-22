import { IComponentPropsExtended } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(props: IComponentPropsExtended) {
  return (
    <ClientComponent
      attributeKeysToAttributes={props.attributeKeysToAttributes}
      productsToAttributes={props.productsToAttributes}
      storesToAttributes={props.storesToAttributes}
      attributesToBillingModuleCurrencies={
        props.attributesToBillingModuleCurrencies
      }
      variant={props.variant}
      id={props.id}
      data={props.data}
      className={props.className}
      language={props.language}
      isServer={props.isServer}
    />
  );
}
