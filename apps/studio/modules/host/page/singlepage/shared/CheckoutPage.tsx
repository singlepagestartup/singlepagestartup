"use client";
import { Component as EcommerceModuleOrder } from "../../../../ecommerce/order";
import { orderHistory } from "../rbac-module-subject-me-customer-orders/fixture";
import {
  defaultCartItems,
  formatCartMoney,
  getCartTotals,
} from "../../../../ecommerce/cart/shared";
import { checkoutPages, hostPages, storyHref } from "../framework/routes";
import { WorkspacePage } from "./WorkspacePage";

const paths = {
  details: "/checkout",
  payment: "/checkout/payment",
  confirmation: "/checkout/confirmation",
} as const;
interface Props {
  variant: string;
  step: keyof typeof paths;
  language: "ru" | "en";
  orderId?: string;
  cartQuantity?: number;
}
export function CheckoutPage({
  step,
  language,
  variant,
  orderId,
  cartQuantity = 1,
}: Props) {
  const quantity =
    Number.isSafeInteger(cartQuantity) && cartQuantity > 0 ? cartQuantity : 1;
  const items = defaultCartItems.map((item) => ({ ...item, quantity }));
  const en = language === "en";
  const order = orderId
    ? orderHistory(language).find((row) => row.id === orderId)
    : undefined;
  function go(to: keyof typeof paths) {
    const target =
      storyHref(checkoutPages[paths[to]]) +
      "&args=language:" +
      language +
      (order ? ";orderId:" + order.id : ";cartQuantity:" + quantity);
    window.open(target, "_top");
  }
  return (
    <WorkspacePage
      key={quantity}
      initialCartItems={
        order ? undefined : step === "confirmation" ? [] : items
      }
      variant={variant}
      language={language}
      title={en ? "Checkout" : "Оформление заказа"}
      path={paths[step]}
    >
      <div className="@container mx-auto grid w-full max-w-7xl min-w-0 gap-6 px-4 py-8 sm:px-6 lg:px-8 [&_[data-variant=checkout-stepper-default]]:py-0 [&_[data-variant=checkout-stepper-default]>div]:px-0 [&_h1]:text-3xl">
        <EcommerceModuleOrder
          variant="checkout-stepper-default"
          currentStep={step}
          showBreadcrumb={false}
        />
        {step === "confirmation" ? (
          order ? (
            <EcommerceModuleOrder
              variant="checkout-confirmation-default"
              orderId={order.id}
              date={order.date}
              amount={order.checkout?.total}
              title={en ? "Order preview" : "Пример оформления"}
              status={en ? "Preview" : "Пример"}
              description={en ? "No payment was made" : "Деньги не списаны"}
              email=""
              nextSteps={[
                {
                  title: en ? "Order history" : "История заказов",
                  description: en
                    ? "This preview leaves the original order unchanged."
                    : "Исходный заказ остался без изменений.",
                },
              ]}
              homeLabel={en ? "Orders" : "Заказы"}
              homeHref={
                storyHref(hostPages["/rbac/subjects/orders"]) +
                "&args=language:" +
                language
              }
            />
          ) : (
            <EcommerceModuleOrder
              variant="checkout-confirmation-default"
              amount={formatCartMoney(getCartTotals(items).total)}
            />
          )
        ) : (
          <div className="grid min-w-0 items-start gap-6 @[48rem]:grid-cols-[minmax(0,1fr)_20rem]">
            {step === "details" ? (
              <EcommerceModuleOrder
                variant="checkout-details-default"
                actionDisabled={false}
                onContinue={() => go("payment")}
                actionLabel={en ? "Continue to payment" : "Перейти к оплате"}
              />
            ) : (
              <EcommerceModuleOrder
                variant="checkout-payment-default"
                onBack={() => go("details")}
                onConfirm={() => go("confirmation")}
                actionLabel={en ? "Confirm preview" : "Подтвердить в примере"}
              />
            )}
            <aside className="min-w-0 @[48rem]:sticky @[48rem]:top-24">
              {order ? (
                <section className="grid gap-4 rounded-2xl border border-border bg-card p-5 text-sm">
                  <h2 className="text-base font-semibold">
                    {en ? "Repeat order" : "Повтор заказа"} №{order.id}
                  </h2>
                  {order.lines.map((line) => (
                    <div
                      key={line.id}
                      className="flex flex-wrap justify-between gap-2"
                    >
                      <span>
                        {line.title} × {line.quantity}
                      </span>
                      <span>{line.priceLabel}</span>
                    </div>
                  ))}
                  <div className="flex justify-between gap-3 border-t border-border pt-4 font-semibold">
                    <span>{en ? "Order total" : "Итого"}</span>
                    <span>{order.checkout?.total}</span>
                  </div>
                </section>
              ) : (
                <EcommerceModuleOrder
                  variant="summary-default"
                  items={items}
                  editable={false}
                  compact
                />
              )}
            </aside>
          </div>
        )}
      </div>
    </WorkspacePage>
  );
}
