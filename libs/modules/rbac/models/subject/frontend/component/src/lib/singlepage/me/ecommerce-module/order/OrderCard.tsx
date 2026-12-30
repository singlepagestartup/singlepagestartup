import { memo, type ReactNode } from "react";
import { Component as EcommerceModuleProduct } from "@sps/ecommerce/models/product/frontend/component";
import { formatCurrencyAmount } from "@sps/shared-frontend-client-utils";
import { orderSummary } from "./orderSummary";
import type { IResult } from "@sps/rbac/models/subject/sdk/server";
interface IOrderCardProps {
  ecommerceModuleOrder: IResult["IEcommerceModuleOrderListResult"][number];
  language: string;
  children?: ReactNode;
}
export const OrderCard = memo(function OrderCard({
  ecommerceModuleOrder: order,
  language,
  children,
}: IOrderCardProps) {
  const ru = language === "ru";
  const { title, date, displayStatus, status } = orderSummary(order, language);
  const lines = order.customerDetails?.lines ?? [];
  return (
    <article
      data-module="ecommerce"
      data-model="order"
      data-id={order.id}
      data-variant={order.variant}
      className="min-w-0 rounded-2xl border border-border bg-card p-5 text-card-foreground"
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold leading-6 tracking-tight">
            {title}
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">{date}</p>
        </div>
        <span className="max-w-full rounded-full bg-muted px-3 py-1 text-xs font-medium [overflow-wrap:anywhere]">
          {status}
        </span>
      </header>
      {lines.length ? (
        <ul className="mt-4 divide-y divide-border border-t border-border">
          {lines.map((line) => (
            <li key={line.id} className="min-w-0">
              <EcommerceModuleProduct
                isServer={false}
                dataSource="props"
                variant="customer-order-line"
                data={{
                  id: line.productId,
                  title: line.title,
                  slug: line.productSlug,
                }}
                language={language}
                quantity={line.quantity}
                coverUrl={line.coverUrl}
                priceLabel={
                  line.price
                    ? `${formatCurrencyAmount(line.price.exactAmount ?? line.price.amount, language)} ${line.price.symbol}`
                    : displayStatus === "awaiting-result"
                      ? ru
                        ? "Сумма в счёте заказа"
                        : "Amount on the order invoice"
                      : undefined
                }
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground">
          {ru
            ? "Состав заказа не сохранился."
            : "Item details are unavailable for this order."}
        </p>
      )}
      {children}
    </article>
  );
});
