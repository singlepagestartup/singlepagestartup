import { Component as ClientComponent } from "./ClientComponent";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      language={props.language}
      isServer={false}
      url={props.url}
      showExecutions={props.showExecutions}
      executionId={props.executionId}
      executionListHref={props.executionListHref}
      executionHref={props.executionHref}
      billingModuleTransactionHref={props.billingModuleTransactionHref}
    />
  );
}
