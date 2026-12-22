import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export type { IIdentityChangeProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      variant={props.variant}
      identity={props.identity}
      onUpdate={props.onUpdate}
      subjectId={props.subjectId}
      mode={props.mode}
      onVerified={props.onVerified}
    />
  );
}
