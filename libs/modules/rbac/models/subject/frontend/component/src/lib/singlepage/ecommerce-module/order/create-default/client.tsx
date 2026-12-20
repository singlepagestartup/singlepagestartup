"use client";

import { api as ecommerceModuleStoresToProductsApi } from "@sps/ecommerce/relations/stores-to-products/sdk/client";
import { Component as ClientComponent } from "./ClientComponent";
import type { IComponentPropsExtended } from "./interface";

export default function Reader(props: IComponentPropsExtended) {
  const offersQuery = ecommerceModuleStoresToProductsApi.find({
    params: {
      filters: {
        and: [
          {
            column: "productId",
            method: "eq",
            value: props.ecommerceModuleProduct.id,
          },
          { column: "variant", method: "eq", value: "default" },
          ...(props.ecommerceModuleOfferId
            ? [
                {
                  column: "id",
                  method: "eq",
                  value: props.ecommerceModuleOfferId,
                },
              ]
            : []),
          ...(props.ecommerceModuleStore
            ? [
                {
                  column: "storeId",
                  method: "eq",
                  value: props.ecommerceModuleStore.id,
                },
              ]
            : []),
        ],
      },
    },
  });

  return (
    <ClientComponent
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
      offersQuery={{
        data: offersQuery.data,
        isPending: offersQuery.isPending,
        isError: offersQuery.isError,
        refetch: offersQuery.refetch,
      }}
    />
  );
}
