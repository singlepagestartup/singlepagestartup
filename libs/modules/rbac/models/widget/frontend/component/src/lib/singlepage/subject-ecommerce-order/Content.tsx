"use client";

import { Component as Subject } from "@sps/rbac/models/subject/frontend/component";
import { Component as EcommerceModuleOrder } from "@sps/ecommerce/models/order/frontend/component";
import { IContentProps } from "./interface";

export function Component(props: IContentProps) {
  return (
    <Subject
      language={props.language}
      isServer={false}
      variant="authentication-me-default"
    >
      {({ data: subject }) => {
        if (!subject) {
          return <></>;
        }

        return (
          <Subject
            isServer={false}
            variant="ecommerce-module-order-list-default"
            data={subject}
            language={props.language}
            apiProps={{
              params: {
                filters: {
                  and: [
                    {
                      column: "type",
                      method: "eq",
                      value: "cart",
                    },
                  ],
                },
              },
            }}
          >
            {({ data: ecommerceModuleOrders }) => {
              return ecommerceModuleOrders?.map((ecommerceModuleOrder) => {
                return (
                  <Subject
                    key={ecommerceModuleOrder.id}
                    isServer={false}
                    variant="ecommerce-module-order-list-orders-to-products-default"
                    data={subject}
                    language={props.language}
                    apiProps={{
                      params: {
                        filters: {
                          and: [
                            {
                              column: "orderId",
                              method: "eq",
                              value: ecommerceModuleOrder.id,
                            },
                          ],
                        },
                      },
                    }}
                  >
                    {({ data: ecommerceModuleOrdersToProducts }) => {
                      return (
                        <EcommerceModuleOrder
                          isServer={false}
                          variant="cart-default"
                          dataSource="props"
                          data={ecommerceModuleOrder}
                          ordersToProducts={ecommerceModuleOrdersToProducts}
                          language={props.language}
                        />
                      );
                    }}
                  </Subject>
                );
              });
            }}
          </Subject>
        );
      }}
    </Subject>
  );
}
