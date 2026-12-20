import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export type { IMessageListProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      variant={props.variant}
      threadId={props.threadId}
      messages={props.messages}
      className={props.className}
    />
  );
}
