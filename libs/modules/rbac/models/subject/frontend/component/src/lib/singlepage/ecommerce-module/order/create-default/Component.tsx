import { IComponentPropsExtended } from "./interface";
import Reader from "./client";

export function Component(props: IComponentPropsExtended) {
  return (
    <Reader
      isServer={props.isServer}
      variant={props.variant}
      data={props.data}
      language={props.language}
      billingModule={props.billingModule}
      className={props.className}
      ecommerceModuleProduct={props.ecommerceModuleProduct}
      ecommerceModuleStore={props.ecommerceModuleStore}
      ecommerceModuleOfferId={props.ecommerceModuleOfferId}
      openServiceDiscussionOnSubmit={props.openServiceDiscussionOnSubmit}
      excludedOfferIds={props.excludedOfferIds}
      hideConfiguration={props.hideConfiguration}
      checkoutSlot={props.checkoutSlot}
    />
  );
}
