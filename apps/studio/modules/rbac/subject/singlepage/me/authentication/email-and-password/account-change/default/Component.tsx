import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export type { IAccountChangeProps } from "./interface";

export function Component(props: IComponentProps = {}) {
  return (
    <ClientComponent
      variant={props.variant}
      kind={props.kind}
      email={props.email}
      onComplete={props.onComplete}
      onCancel={props.onCancel}
    />
  );
}
