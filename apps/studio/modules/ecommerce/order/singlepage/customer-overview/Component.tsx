import { variant, type IComponentProps } from "./interface";
import { ShoppingBag } from "lucide-react";
import { WorkspaceNotice } from "../../../../shared/record-table";
import { settingsFormStyles } from "@sps/shared-ui-shadcn/form/styles";
import { twMerge } from "tailwind-merge";

import { OrderCard } from "./OrderCard";
export function Component(props: IComponentProps) {
  const en = props.language === "en";
  const checkout = props.order?.checkout;
  return (
    <div
      data-module="ecommerce"
      data-model="order"
      data-variant={variant}
      data-ds-block="ecommerce.order.customer-overview"
      data-id={props.order?.id}
      className="grid min-w-0 gap-5"
    >
      {props.order ? (
        <>
          <OrderCard language={props.language} order={props.order}>
            {checkout && (
              <div className="mt-3 grid gap-4 border-t border-border pt-5">
                <dl className="grid min-w-0 gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
                  {[
                    [en ? "Order total" : "Сумма заказа", checkout.total],
                    [
                      en ? "Payment method" : "Способ оплаты",
                      checkout.paymentMethod,
                    ],
                    [en ? "Paid on" : "Дата оплаты", checkout.paidAt],
                    [en ? "Receipt email" : "Почта для чека", checkout.email],
                    [en ? "Delivery" : "Получение заказа", checkout.delivery],
                    [
                      en ? "Subscription period" : "Период подписки",
                      checkout.subscriptionPeriod,
                    ],
                    [
                      en ? "Order notes" : "Комментарий к заказу",
                      checkout.comment,
                    ],
                  ].map(
                    ([label, value]) =>
                      value && (
                        <div
                          key={label}
                          className="grid min-w-0 content-start gap-1"
                        >
                          <dt className="text-sm text-muted-foreground">
                            {label}
                          </dt>
                          <dd className="whitespace-pre-line break-words text-sm font-medium">
                            {value}
                          </dd>
                        </div>
                      ),
                  )}
                </dl>
                {checkout.downloadReceipt && (
                  <button
                    type="button"
                    className={twMerge(
                      settingsFormStyles.secondary,
                      "w-fit px-3",
                    )}
                    onClick={checkout.downloadReceipt}
                  >
                    {en ? "Download receipt" : "Скачать чек"}
                  </button>
                )}
              </div>
            )}
            {props.result && (
              <div className="mt-3 grid gap-3 border-t border-border pt-5">
                <p className="break-words text-sm font-medium">
                  {props.result.name}
                </p>
                <button
                  type="button"
                  className={twMerge(
                    props.result.savedToKnowledge
                      ? settingsFormStyles.danger
                      : settingsFormStyles.secondary,
                    "w-fit px-3",
                  )}
                  onClick={props.result.onChange}
                >
                  {props.result.savedToKnowledge
                    ? "Удалить из знаний профиля"
                    : "Сохранить в знания"}
                </button>
                {props.result.savedToKnowledge && (
                  <p role="status" className="text-sm text-muted-foreground">
                    В знаниях вашего профиля
                  </p>
                )}
              </div>
            )}
          </OrderCard>
          {props.discussion ?? (
            <p className="text-sm text-muted-foreground">
              {en
                ? "No messages on this order."
                : "У этого заказа нет переписки."}
            </p>
          )}
        </>
      ) : (
        <WorkspaceNotice
          icon={ShoppingBag}
          role="alert"
          title={en ? "Order unavailable." : "Заказ недоступен."}
        />
      )}
    </div>
  );
}
