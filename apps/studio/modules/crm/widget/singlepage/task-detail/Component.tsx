import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      variant={props.variant}
      task={props.task}
      workflow={props.workflow}
      people={props.people}
      audience={props.audience}
      canReadConversation={props.canReadConversation}
      onAssign={props.onAssign}
    />
  );
}
