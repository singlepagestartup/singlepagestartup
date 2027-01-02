import { Component as ClientComponent } from "./ClientComponent";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      data={props.data}
      en={props.en}
      update={props.update}
      navigate={props.navigate}
      original={props.original}
      onSaved={props.onSaved}
    />
  );
}
