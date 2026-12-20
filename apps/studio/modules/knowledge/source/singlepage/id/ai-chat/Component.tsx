import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export type { ISourceCardProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      variant={props.variant}
      discussing={props.discussing}
      onDiscuss={props.onDiscuss}
    />
  );
}
