import { ChevronRight, Package, PackageOpen } from "lucide-react";
import type { IComponentProps } from "./interface";

const columns =
  "grid grid-cols-[minmax(0,1fr)_minmax(4rem,0.6fr)_1rem] items-center gap-x-2 px-5 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_1rem] md:gap-x-4";

export function Component(props: IComponentProps) {
  const en = props.language === "en";
  return (
    <div
      data-module="rbac"
      data-model="subject"
      data-variant="me-ecommerce-module-order-list-customer-default"
      className="grid min-w-0 gap-5"
    >
      {props.orders.length ? (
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
            {props.orders.map((order) => {
              const first = order.lines[0];
              const more = order.lines.length - 1;
              const title = (en ? "Order #" : "Заказ №") + order.id.slice(0, 8);
              return (
                <li key={order.id}>
                  <a
                    className={
                      columns +
                      " group w-full min-w-0 gap-y-1.5 py-4 text-sm transition-colors hover:bg-muted/60 active:bg-muted motion-reduce:transition-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                    }
                    id={"order-" + order.id}
                    href={props.detailHrefs[order.id]}
                    onClick={(event) => {
                      if (props.onOpen) {
                        event.preventDefault();
                        props.onOpen(order.id);
                      }
                    }}
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span className="hidden size-10 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground md:grid">
                        <Package size={20} aria-hidden />
                      </span>
                      <span className="grid min-w-0 gap-0.5">
                        <span className="font-semibold [overflow-wrap:anywhere]">
                          {title}
                        </span>
                        {first && (
                          <span className="min-w-0 text-xs leading-4 text-muted-foreground [overflow-wrap:anywhere]">
                            {first.title}
                            {more > 0 && (
                              <span className="whitespace-nowrap">
                                {en
                                  ? " and " + more + " more"
                                  : " и ещё " + more}
                              </span>
                            )}
                          </span>
                        )}
                      </span>
                    </span>
                    <span className="col-start-1 row-start-2 text-xs text-muted-foreground md:col-start-2 md:row-start-1 md:text-sm">
                      {order.date}
                    </span>
                    <span
                      className={
                        "col-span-2 col-start-1 row-start-3 w-fit max-w-full rounded-full px-3 py-1 text-xs font-medium [overflow-wrap:anywhere] md:col-span-1 md:col-start-3 md:row-start-1 " +
                        (order.checkout?.paidAt ? "bg-primary/25" : "bg-muted")
                      }
                    >
                      {order.status}
                    </span>
                    <span className="col-start-2 row-start-1 text-end font-medium tabular-nums [overflow-wrap:anywhere] md:col-start-4">
                      <span className="sr-only">
                        {en ? "Order total " : "Сумма заказа "}
                      </span>
                      {order.checkout?.total ??
                        (en ? "Unavailable" : "Нет данных")}
                    </span>
                    <ChevronRight
                      className="col-start-3 row-start-1 text-muted-foreground group-hover:text-foreground md:col-start-5"
                      size={16}
                      aria-hidden
                    />
                  </a>
                </li>
              );
            })}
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
            {props.language === "en" ? "No orders yet." : "Заказов пока нет."}
          </p>
          <p className="text-sm text-muted-foreground">
            {props.language === "en"
              ? "Your purchases and receipts will appear here."
              : "Здесь появятся ваши покупки и чеки."}
          </p>
        </div>
      )}
    </div>
  );
}
