import { Component as ClientComponent } from "./ClientComponent";
import type { IComponentProps } from "./interface";

export type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      language={props.language}
      module={props.module}
      models={props.models}
    />
  );
}
