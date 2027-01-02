import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export type { ISelectMethodCardProps } from "./interface";

export function Component(props: IComponentProps = {}) {
  return (
    <ClientComponent
      language={props.language}
      variant={props.variant}
      copy={props.copy}
      onSuccess={props.onSuccess}
      recovery={props.recovery}
    />
  );
}
