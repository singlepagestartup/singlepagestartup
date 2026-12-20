import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export type { IProjectSelectItemProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      variant={props.variant}
      selected={props.selected}
      onNavigate={props.onNavigate}
      data={props.data}
    />
  );
}
