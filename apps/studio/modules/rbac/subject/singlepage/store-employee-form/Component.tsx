import { Component as ClientComponent } from "./ClientComponent";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      en={props.en}
      original={props.original}
      data={props.data}
      navigate={props.navigate}
      update={props.update}
    />
  );
}
