import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      variant={props.variant}
      stages={props.stages}
      tasks={props.tasks}
      people={props.people}
      pendingIds={props.pendingIds}
      onOpenTask={props.onOpenTask}
      onRequestMove={props.onRequestMove}
    />
  );
}
