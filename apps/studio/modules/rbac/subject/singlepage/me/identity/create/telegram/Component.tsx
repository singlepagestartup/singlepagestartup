import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export type { IIdentityCreateProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      variant={props.variant}
      onComplete={props.onComplete}
      account={props.account}
      subjectId={props.subjectId}
      connected={props.connected}
      reconnect={props.reconnect}
    />
  );
}
