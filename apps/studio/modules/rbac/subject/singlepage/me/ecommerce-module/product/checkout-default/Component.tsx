import { Component as ClientComponent } from "./ClientComponent";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      language={props.language}
      formId={props.formId}
      methods={props.methods}
      seller={props.seller}
      accountName={props.accountName}
      total={props.total}
      ready={props.ready}
      cart={props.cart}
    />
  );
}
