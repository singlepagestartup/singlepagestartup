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
      onMessage={props.onMessage}
      language={props.language}
      onRelated={props.onRelated}
      onOrder={props.onOrder}
      onEdit={props.onEdit}
      onEmployee={props.onEmployee}
      onAssign={props.onAssign}
    />
  );
}
