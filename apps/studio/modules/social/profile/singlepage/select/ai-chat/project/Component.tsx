import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export type { IProjectSelectProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      variant={props.variant}
      onNavigate={props.onNavigate}
      profileId={props.profileId}
      pending={props.pending}
      onCloseAutoFocus={props.onCloseAutoFocus}
    />
  );
}
