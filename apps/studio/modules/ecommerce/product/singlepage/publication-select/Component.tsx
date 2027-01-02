import { Component as ClientComponent } from "./ClientComponent";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      language={props.language}
      products={props.products}
      selected={props.selected}
      onChange={props.onChange}
    />
  );
}
