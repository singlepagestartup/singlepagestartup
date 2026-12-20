import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      variant={props.variant}
      billingModuleWalletHref={props.billingModuleWalletHref}
      storeWalletAssignmentsHref={props.storeWalletAssignmentsHref}
      language={props.language}
      isServer={props.isServer}
      className={props.className}
    />
  );
}
