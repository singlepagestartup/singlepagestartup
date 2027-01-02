import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      variant={props.variant}
      initialWorkflow={props.initialWorkflow}
      people={props.people}
      language={props.language}
      onCancel={props.onCancel}
      onSave={props.onSave}
    />
  );
}
