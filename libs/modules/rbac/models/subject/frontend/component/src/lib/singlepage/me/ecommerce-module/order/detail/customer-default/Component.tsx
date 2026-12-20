import { OrderSupport } from "./OrderSupport";
import { WalletPayments } from "../../WalletPayments";
import { OrderCheckoutDetails } from "./OrderCheckoutDetails";
import { OrderResultKnowledge } from "./OrderResultKnowledge";
import { WalletRenewal } from "./WalletRenewal";
import { OrderCard } from "../../OrderCard";
import type { IComponentPropsExtended } from "./interface";
export function Component(props: IComponentPropsExtended) {
  const ru = props.language === "ru";
  const order = props.ecommerceModuleOrder;
  const discussion = order?.customerDetails?.discussion;
  const result = order?.customerDetails?.deliveredResult;
  return (
    <div
      className="grid min-w-0 gap-5"
      data-module="rbac"
      data-model="subject"
      data-id={props.subjectId}
      data-variant={props.variant}
    >
      {order ? (
        <>
          <OrderCard ecommerceModuleOrder={order} language={props.language}>
            <OrderCheckoutDetails
              order={order}
              subjectId={props.subjectId}
              language={props.language}
            />
            <WalletRenewal
              key={order.id}
              enabled={
                order.purchaseDetails?.canCancelSubscriptionRenewal === true ||
                order.purchaseDetails?.canCancelWalletRenewal === true
              }
              scheduled={
                order.purchaseDetails?.nextPeriod?.automaticWalletPayment
              }
              subjectId={props.subjectId}
              orderId={order.id}
              language={props.language}
            />
            {props.walletRenewalCheckout}
            {result && (
              <OrderResultKnowledge
                key={result.id}
                subjectId={props.subjectId}
                orderId={order.id}
                result={result}
                language={props.language}
              />
            )}
          </OrderCard>
          <WalletPayments
            key={props.subjectId + order.id}
            subjectId={props.subjectId}
            orderId={order.id}
            language={props.language}
          />
          {discussion ? (
            props.renderDiscussion(discussion)
          ) : order.customerDetails?.canOpenOrderSupport ? (
            <OrderSupport
              key={order.id}
              subjectId={props.subjectId}
              orderId={order.id}
              language={props.language}
              renderDiscussion={props.renderDiscussion}
            />
          ) : (
            <p className="text-sm text-muted-foreground">
              {ru
                ? "У этого заказа нет переписки."
                : "There is no discussion for this order."}
            </p>
          )}
        </>
      ) : (
        <p role="status">{ru ? "Заказ недоступен." : "Order unavailable."}</p>
      )}
    </div>
  );
}
