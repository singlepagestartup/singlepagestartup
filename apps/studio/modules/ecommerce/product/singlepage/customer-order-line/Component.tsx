import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      variant={props.variant}
      data={props.data}
      language={props.language}
      quantity={props.quantity}
      priceLabel={props.priceLabel}
      coverUrl={props.coverUrl}
    />
  );
}
