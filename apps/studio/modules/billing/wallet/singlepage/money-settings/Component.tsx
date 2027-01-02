import { Component as ClientComponent } from "./ClientComponent";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      wallet={props.wallet}
      language={props.language}
      onSave={props.onSave}
      onClose={props.onClose}
    />
  );
}
