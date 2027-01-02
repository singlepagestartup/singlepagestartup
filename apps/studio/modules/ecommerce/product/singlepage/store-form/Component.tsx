import { Component as ClientComponent } from "./ClientComponent";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      data={props.data}
      companies={props.companies}
      en={props.en}
      original={props.original}
      navigate={props.navigate}
      update={props.update}
    />
  );
}
