"use client";
import "client-only";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import {
  CustomerOrderSession,
  OrderQueryResult,
} from "../../CustomerOrderSession";
import { WalletCheckout } from "../../../../../ecommerce-module/order/checkout-default/WalletCheckout";
import { walletCheckoutVersion } from "../../../../../ecommerce-module/order/list/checkout-default/utils";
import { Component as ChildComponent } from "./Component";
import type { IComponentProps } from "./interface";
export function Component(props: IComponentProps) {
  return (
    <CustomerOrderSession language={props.language} skeleton={props.skeleton}>
      {(subjectId, authenticated) => (
        <Orders
          key={subjectId}
          {...props}
          subjectId={subjectId}
          authenticated={authenticated}
        />
      )}
    </CustomerOrderSession>
  );
}
function Orders(
  props: IComponentProps & { subjectId: string; authenticated: boolean },
) {
  const orderId = props.ecommerceModuleOrderId;
  const query = subjectApi.ecommerceModuleOrderList({
    id: props.subjectId,
    params: {
      includeCustomerDetails: true,
      includePurchaseDetails: props.authenticated,
      limit: 1,
      filters: {
        and: [
          { column: "type", method: "eq", value: "history" },
          { column: "id", method: "eq", value: orderId },
        ],
      },
    },
    reactQueryOptions: { enabled: Boolean(orderId) },
  });
  if (!orderId) return <ChildComponent {...props} />;
  return (
    <OrderQueryResult
      language={props.language}
      authenticated={props.authenticated}
      query={query}
    >
      {(orders) => {
        const order = orders.find((order) => order.id === orderId);
        const purchase = order?.purchaseDetails;
        const next = purchase?.nextPeriod;
        return (
          <ChildComponent
            {...props}
            ecommerceModuleOrder={order}
            walletRenewalCheckout={
              purchase?.canCancelWalletRenewal && next?.requiresConfirmation ? (
                <WalletRenewalCheckout
                  key={next.orderId}
                  orderId={next.orderId}
                  subjectId={props.subjectId}
                  language={props.language}
                />
              ) : null
            }
          />
        );
      }}
    </OrderQueryResult>
  );
}

function WalletRenewalCheckout({
  orderId,
  subjectId,
  language,
}: {
  orderId: string;
  subjectId: string;
  language: string;
}) {
  const cart = subjectApi.ecommerceModuleOrderList({
    id: subjectId,
    params: {
      includeCartDetails: true,
      limit: 1,
      filters: {
        and: [
          { column: "type", method: "eq", value: "cart" },
          { column: "id", method: "eq", value: orderId },
        ],
      },
    },
  });
  return (
    <div className="mt-4 grid gap-2">
      <p className="text-sm">
        {language === "ru"
          ? "Подтвердите оплату следующего периода."
          : "Confirm payment for the next period."}
      </p>
      <OrderQueryResult language={language} authenticated query={cart}>
        {(orders) => {
          const order = orders.find((order) => order.id === orderId);
          const currencyId = order?.cartDetails?.billingModuleCurrencyId;
          return order && currencyId ? (
            <WalletCheckout
              subjectId={subjectId}
              orderId={order.id}
              currencyId={currencyId}
              checkoutVersion={walletCheckoutVersion(order)}
              language={language}
            />
          ) : null;
        }}
      </OrderQueryResult>
    </div>
  );
}
