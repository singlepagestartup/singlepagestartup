import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export type { IPendingFileProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      variant={props.variant}
      disabled={props.disabled}
      onRemove={props.onRemove}
      file={props.file}
      onMove={props.onMove}
      onReorder={props.onReorder}
      first={props.first}
      last={props.last}
    />
  );
}
