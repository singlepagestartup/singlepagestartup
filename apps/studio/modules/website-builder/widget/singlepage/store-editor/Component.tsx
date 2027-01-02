import { Component as ClientComponent } from "./ClientComponent";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      value={props.value}
      onChange={props.onChange}
      en={props.en}
    />
  );
}
