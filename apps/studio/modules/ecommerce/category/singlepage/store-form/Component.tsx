import { Component as ClientComponent } from "./ClientComponent";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      en={props.en}
      data={props.data}
      onSave={props.onSave}
      onCancel={props.onCancel}
      initial={props.initial}
      offers={props.offers}
    />
  );
}
