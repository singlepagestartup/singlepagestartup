import { variant, type IComponentProps } from "./interface";
import {
  workspaceTable,
  WorkspaceNotice,
} from "../../../../shared/record-table";
import { ChevronRight, Package, PackageOpen } from "lucide-react";
import { orderTitle } from "../../shared/orderTitle";

const columns =
  "grid grid-cols-[minmax(0,1fr)_minmax(4rem,0.6fr)_1rem] items-center gap-x-2 px-5 md:gap-x-4 " +
  workspaceTable.orders;

export function Component(props: IComponentProps) {
  const en = props.language === "en";
  return (
    <div
      data-module="ecommerce"
      data-model="order"
      data-variant={variant}
      data-ds-block="ecommerce.order.customer-list"
      className="grid min-w-0 gap-5"
    >
      {props.orders.length ? (
        <div className={workspaceTable.card}>
          <div
            aria-hidden
            className={columns + " py-3 " + workspaceTable.header}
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
              const title = orderTitle(order.id, en ? "en" : "ru");
              return (
                <li
                  key={order.id}
                  data-module="ecommerce"
                  data-model="order"
                  data-id={order.id}
                  data-variant={variant}
                >
                  <a
                    className={columns + " gap-y-1.5 " + workspaceTable.row}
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
                      <span className={workspaceTable.icon + " hidden md:grid"}>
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
                        "col-span-2 col-start-1 row-start-3 w-fit max-w-full rounded-full px-2.5 py-1 text-xs font-medium [overflow-wrap:anywhere] md:col-span-1 md:col-start-3 md:row-start-1 " +
                        (order.checkout?.paidAt
                          ? "bg-primary/20 text-foreground/80"
                          : "bg-muted text-muted-foreground")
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
        <WorkspaceNotice
          icon={PackageOpen}
          title={
            props.language === "en" ? "No orders yet." : "Заказов пока нет."
          }
          description={
            props.language === "en"
              ? "Your purchases and receipts will appear here."
              : "Здесь появятся ваши покупки и чеки."
          }
        />
      )}
    </div>
  );
}
