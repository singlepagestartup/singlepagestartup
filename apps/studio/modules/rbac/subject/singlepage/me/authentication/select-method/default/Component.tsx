import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export type { TAuthenticationMethod, ISelectMethodProps } from "./interface";

export { RecoveryNotice } from "./ClientComponent";

export function Component(props: IComponentProps = {}) {
  return (
    <ClientComponent
      language={props.language}
      variant={props.variant}
      onSuccess={props.onSuccess}
      recovery={props.recovery}
      initialMethod={props.initialMethod}
    />
  );
}
