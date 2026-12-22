import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export type { ILoginCopy, ILoginProps, ILoginErrors } from "./interface";

export function Component(props: IComponentProps = {}) {
  return (
    <ClientComponent
      variant={props.variant}
      copy={props.copy}
      onSuccess={props.onSuccess}
    />
  );
}
