import { Component as ClientComponent } from "./ClientComponent";
import { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      language={props.language}
      isServer={false}
      variant={props.variant}
      data={props.data}
      billingModuleWalletHref={props.billingModuleWalletHref}
      storeWalletAssignmentsHref={props.storeWalletAssignmentsHref}
    />
  );
}
