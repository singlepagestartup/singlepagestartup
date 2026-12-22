import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      variant={props.variant}
      store={props.store}
      screen={props.screen}
      offer={props.offer}
      discussion={props.discussion}
      order={props.order}
      delivery={props.delivery}
      onBackToOffer={props.onBackToOffer}
    />
  );
}
