import { Component as ClientComponent } from "./ClientComponent";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      data={props.data}
      en={props.en}
      navigate={props.navigate}
      customer={props.customer}
    />
  );
}
