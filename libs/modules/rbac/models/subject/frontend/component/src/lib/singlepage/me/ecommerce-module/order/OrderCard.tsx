import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { memo, type ReactNode } from "react";
import { Component as EcommerceModuleProduct } from "@sps/ecommerce/models/product/frontend/component";
import { formatCurrencyAmount } from "@sps/shared-frontend-client-utils";
import {
  orderDisplayStatus,
  orderStatusLabel,
} from "@sps/ecommerce/models/order/sdk/model";
import type { IResult } from "@sps/rbac/models/subject/sdk/server";
interface IOrderCardProps {
  ecommerceModuleOrder: IResult["IEcommerceModuleOrderListResult"][number];
  language: string;
  href?: string;
  children?: ReactNode;
}
export const OrderCard = memo(function OrderCard({
  ecommerceModuleOrder: order,
  language,
  href,
  children,
}: IOrderCardProps) {
  const ru = language === "ru";
  const title = (ru ? "Заказ №" : "Order #") + order.id.slice(0, 8);
  const date = new Intl.DateTimeFormat(language, {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(new Date(order.createdAt));
  const displayStatus = orderDisplayStatus(
    order.status,
    order.customerDetails?.workState,
    order,
  );
  const status = orderStatusLabel(displayStatus, language);
  const total = order.customerDetails?.checkout?.total;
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
            {href ? (
              <Link
                className="relative inline-flex items-center gap-1 rounded-lg underline-offset-4 after:absolute after:-inset-y-2.5 after:inset-x-0 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
                href={href}
              >
                {title}
                <ChevronRight
                  aria-hidden
                  size={16}
                  className="shrink-0 text-muted-foreground"
                />
              </Link>
            ) : (
              title
            )}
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
      {href && total && (
        <footer className="flex min-w-0 flex-wrap items-baseline justify-between gap-3 border-t border-border pt-4">
          <span className="text-sm text-muted-foreground">
            {ru ? "Сумма заказа" : "Order total"}
          </span>
          <strong className="text-end text-lg font-semibold tabular-nums [overflow-wrap:anywhere]">
            {`${formatCurrencyAmount(total.exactAmount ?? total.amount, language)} ${total.symbol}`}
          </strong>
        </footer>
      )}
      {children}
    </article>
  );
});
