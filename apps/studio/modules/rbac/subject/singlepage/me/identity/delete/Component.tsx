import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export type { IIdentityDeleteProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      variant={props.variant}
      identity={props.identity}
      subjectId={props.subjectId}
      onDelete={props.onDelete}
    />
  );
}
