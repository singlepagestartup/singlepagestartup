import { IComponentPropsExtended } from "./interface";
import { cn } from "@sps/shared-frontend-client-utils";
import { Component as OrdersToProducts } from "@sps/ecommerce/relations/orders-to-products/frontend/component";
import type { IOrderLineTotal } from "@sps/ecommerce/relations/orders-to-products/sdk/model";

export function Component(props: IComponentPropsExtended) {
  return (
    <div
      data-module="ecommerce"
      data-model="order"
      data-id={props.data?.id}
      data-variant={props.variant}
      className={cn("w-full flex flex-col", props.className)}
    >
      <OrdersToProducts
        language={props.language}
        isServer={false}
        variant="find"
        apiProps={{
          params: {
            filters: {
              and: [
                {
                  column: "orderId",
                  method: "eq",
                  value: props.data.id,
                },
              ],
            },
          },
        }}
      >
        {({ data: ordersToProducts }) => {
          return ordersToProducts?.map((entity) => {
            return (
              <OrdersToProducts
                language={props.language}
                key={entity.id}
                isServer={false}
                variant="id-total-default"
                data={entity}
              >
                {({ data }) => {
                  const totalsByCurrency = new Map<string, IOrderLineTotal>();
                  for (const entry of data) {
                    const currencyId = entry.billingModuleCurrency.id;
                    const previous = totalsByCurrency.get(currencyId);
                    totalsByCurrency.set(currencyId, {
                      ...entry,
                      total: entry.total + (previous?.total ?? 0),
                    });
                  }
                  return [...totalsByCurrency.values()].map((entry) => (
                    <p key={entry.billingModuleCurrency.id}>
                      {entry.total} {entry.billingModuleCurrency.symbol}
                    </p>
                  ));
                }}
              </OrdersToProducts>
            );
          });
        }}
      </OrdersToProducts>
    </div>
  );
}
