import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      variant={props.variant}
      fixture={props.fixture}
      store={props.store}
      scenario={props.scenario}
    />
  );
}
