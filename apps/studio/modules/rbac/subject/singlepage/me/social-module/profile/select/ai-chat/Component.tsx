import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export type { ISubjectProfileSelectProps } from "./interface";

export function Component(props: IComponentProps = {}) {
  return (
    <ClientComponent
      variant={props.variant}
      onNavigate={props.onNavigate}
      subjectId={props.subjectId}
      profileId={props.profileId}
      pending={props.pending}
      onCloseAutoFocus={props.onCloseAutoFocus}
    />
  );
}
