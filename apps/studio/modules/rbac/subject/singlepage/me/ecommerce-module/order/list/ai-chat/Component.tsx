import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export type { ISubjectOrderListProps } from "./interface";

export function Component(props: IComponentProps = {}) {
  return (
    <ClientComponent
      variant={props.variant}
      copy={props.copy}
      showTokens={props.showTokens}
      empty={props.empty}
      repeatState={props.repeatState}
      repeatOutcome={props.repeatOutcome}
    />
  );
}
