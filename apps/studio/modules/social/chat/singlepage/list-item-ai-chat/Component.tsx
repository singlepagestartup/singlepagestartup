import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export type { IChatListItemProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      variant={props.variant}
      selected={props.selected}
      data={props.data}
      onSelect={props.onSelect}
    />
  );
}
