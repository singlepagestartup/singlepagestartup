import { Component as ClientComponent } from "./ClientComponent";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      language={props.language}
      isServer={false}
      variant={props.variant}
      relationTable={props.relationTable}
      transactionHref={props.transactionHref}
      walletHref={props.walletHref}
    />
  );
}
