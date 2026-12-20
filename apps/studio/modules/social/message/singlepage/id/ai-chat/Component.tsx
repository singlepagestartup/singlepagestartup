import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export type { IMessageOverviewProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      variant={props.variant}
      onSelect={props.onSelect}
      message={props.message}
      agent={props.agent}
      showContext={props.showContext}
    />
  );
}
