import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export type { IThreadSettingsProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      variant={props.variant}
      onSave={props.onSave}
      onDelete={props.onDelete}
      topic={props.topic}
    />
  );
}
