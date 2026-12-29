import { StoreFrame } from "../StoreFrame";
import { ClientComponent } from "./ClientComponent";
import type { IComponentPropsExtended } from "./interface";

export function Component(props: IComponentPropsExtended) {
  const language = props.language || "en";

  return (
    <StoreFrame
      isServer={props.isServer}
      language={language}
      variant={props.variant}
      widgetId={props.data.id}
      ecommerceModuleStoreId={props.ecommerceModuleStoreId}
    >
      {(ecommerceModuleStore) => (
        <ClientComponent
          widgetId={props.data.id}
          ecommerceModuleStore={ecommerceModuleStore}
          billingModuleWalletId={props.billingModuleWalletId}
          billingModuleTransactionId={props.billingModuleTransactionId}
          language={language}
        />
      )}
    </StoreFrame>
  );
}
