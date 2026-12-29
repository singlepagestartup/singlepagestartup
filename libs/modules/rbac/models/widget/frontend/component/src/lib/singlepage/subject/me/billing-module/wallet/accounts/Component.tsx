import { Component as ClientComponent } from "./ClientComponent";
import type { IComponentPropsExtended } from "./interface";
export function Component(props: IComponentPropsExtended) {
  return (
    <div
      data-module="rbac"
      data-model="widget"
      data-id={props.data.id}
      data-variant={props.variant}
      className="contents"
    >
      <ClientComponent
        isServer={false}
        variant={props.variant}
        data={props.data}
        language={props.language}
        billingModuleWalletId={props.billingModuleWalletId}
        billingModuleTransactionId={props.billingModuleTransactionId}
      />
    </div>
  );
}
