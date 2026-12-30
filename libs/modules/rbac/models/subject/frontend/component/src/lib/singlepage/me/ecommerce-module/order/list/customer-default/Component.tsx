import { ChevronRight, Package, PackageOpen } from "lucide-react";
import Link from "next/link";
import { memo } from "react";
import { formatCurrencyAmount } from "@sps/shared-frontend-client-utils";
import { orderSummary } from "../../orderSummary";
import type { IComponentPropsExtended } from "./interface";

const columns =
  "grid grid-cols-[minmax(0,1fr)_minmax(4rem,0.6fr)_1rem] items-center gap-x-2 px-5 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_1rem] md:gap-x-4";

interface IOrderRowProps {
  order: IComponentPropsExtended["ecommerceModuleOrders"][number];
  language: string;
  href: string;
}

const OrderRow = memo(function OrderRow({
  order,
  language,
  href,
}: IOrderRowProps) {
  const en = language !== "ru";
  const { title, date, displayStatus, status } = orderSummary(order, language);
  const paid =
    displayStatus === "paid" || displayStatus === "subscription-paid";
  const lines = order.customerDetails?.lines ?? [];
  const first = lines[0];
  const product =
    first?.title?.[language] ||
    first?.title?.en ||
    Object.values(first?.title ?? {}).find(Boolean) ||
    (first ? (en ? "Product" : "Товар") : undefined);
  const more = lines.length - 1;
  const total = order.customerDetails?.checkout?.total;
  return (
    <article
      data-module="ecommerce"
      data-model="order"
      data-id={order.id}
      data-variant={order.variant}
    >
      <Link
        className={
          columns +
          " group w-full min-w-0 gap-y-1.5 py-4 text-sm transition-colors hover:bg-muted/60 active:bg-muted motion-reduce:transition-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        }
        href={href}
      >
        <span className="flex min-w-0 items-center gap-3">
          <span className="hidden size-10 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground md:grid">
            <Package size={20} aria-hidden />
          </span>
          <span className="grid min-w-0 gap-0.5">
            <span className="font-semibold [overflow-wrap:anywhere]">
              {title}
            </span>
            {product && (
              <span className="min-w-0 text-xs leading-4 text-muted-foreground [overflow-wrap:anywhere]">
                {product}
                {more > 0 && (
                  <span className="whitespace-nowrap">
                    {en ? " and " + more + " more" : " и ещё " + more}
                  </span>
                )}
              </span>
            )}
          </span>
        </span>
        <span className="col-start-1 row-start-2 text-xs text-muted-foreground md:col-start-2 md:row-start-1 md:text-sm">
          {date}
        </span>
        <span
          className={
            "col-span-2 col-start-1 row-start-3 w-fit max-w-full rounded-full px-3 py-1 text-xs font-medium [overflow-wrap:anywhere] md:col-span-1 md:col-start-3 md:row-start-1 " +
            (paid ? "bg-primary/25" : "bg-muted")
          }
        >
          {status}
        </span>
        <span className="col-start-2 row-start-1 text-end font-medium tabular-nums [overflow-wrap:anywhere] md:col-start-4">
          <span className="sr-only">
            {en ? "Order total " : "Сумма заказа "}
          </span>
          {total
            ? `${formatCurrencyAmount(total.exactAmount ?? total.amount, language)} ${total.symbol}`
            : en
              ? "Unavailable"
              : "Нет данных"}
        </span>
        <ChevronRight
          className="col-start-3 row-start-1 text-muted-foreground group-hover:text-foreground md:col-start-5"
          size={16}
          aria-hidden
        />
      </Link>
    </article>
  );
});

export function Component(props: IComponentPropsExtended) {
  const en = props.language !== "ru";
  const base = `/${props.language}/rbac/subjects/orders`;
  return (
    <div
      className="grid min-w-0 gap-5"
      data-module="rbac"
      data-model="subject"
      data-id={props.subjectId}
      data-variant={props.variant}
    >
      {props.ecommerceModuleOrders.length ? (
        <div className="min-w-0 overflow-hidden rounded-2xl border border-border bg-card text-card-foreground">
          <div
            aria-hidden
            className={
              columns +
              " border-b border-border bg-muted/40 py-3 text-xs font-medium text-muted-foreground"
            }
          >
            <span>{en ? "Order" : "Заказ"}</span>
            <span className="hidden md:block">{en ? "Date" : "Дата"}</span>
            <span className="hidden md:block">{en ? "Status" : "Статус"}</span>
            <span className="text-end">{en ? "Total" : "Сумма"}</span>
          </div>
          <ul
            className="divide-y divide-border"
            aria-label={en ? "Orders" : "Заказы"}
          >
            {props.ecommerceModuleOrders.map((order) => (
              <li key={order.id}>
                <OrderRow
                  order={order}
                  language={props.language}
                  href={`${base}/${order.id}`}
                />
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div
          role="status"
          className="grid justify-items-center gap-3 rounded-2xl border border-border bg-card px-5 py-12 text-center"
        >
          <PackageOpen
            aria-hidden
            size={28}
            className="text-muted-foreground"
          />
          <p className="font-semibold">
            {en ? "No orders yet." : "Заказов пока нет."}
          </p>
          <p className="text-sm text-muted-foreground">
            {en
              ? "Your purchases and receipts will appear here."
              : "Здесь появятся ваши покупки и чеки."}
          </p>
        </div>
      )}
      {props.pagination}
    </div>
  );
}
