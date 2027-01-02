import { Component as ClientComponent } from "./ClientComponent";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      wallet={props.wallet}
      name={props.name}
      checked={props.checked}
      onSelect={props.onSelect}
      balance={props.balance}
    />
  );
}
