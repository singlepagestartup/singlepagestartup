import { variant, type IComponentProps } from "./interface";
import {
  workspaceTable,
  WorkspaceNotice,
} from "../../../../shared/record-table";
import { ArrowUpRight, ShoppingBag } from "lucide-react";
import { settingsFormStyles as s } from "@sps/shared-ui-shadcn/form/styles";
export function Component({
  language = "ru",
  orders,
  orderHrefs,
}: IComponentProps) {
  const en = language === "en";
  const title = en ? "Purchases" : "Покупки";
  return (
    <section
      className="grid min-w-0 gap-4"
      data-module="ecommerce"
      data-model="order"
      data-variant={variant}
      data-ds-block="ecommerce.order.customer-purchases"
    >
      <h2 className={s.title + " flex items-center gap-3"}>
        <ShoppingBag aria-hidden size={20} />
        {title}
      </h2>
      {!orders.length ? (
        <WorkspaceNotice
          icon={ShoppingBag}
          title={en ? "No purchases yet." : "Покупок пока нет."}
        />
      ) : (
        <ul
          aria-label={title}
          className={workspaceTable.card + " divide-y divide-border"}
        >
          {orders.map((order) => (
            <li
              key={order.id}
              data-module="ecommerce"
              data-model="order"
              data-id={order.id}
              data-variant={variant}
              className="flex flex-wrap items-center gap-3 px-5 py-4 text-sm"
            >
              <div className="min-w-0 flex-auto">
                <div className="flex flex-wrap items-center gap-2">
                  <strong className="font-semibold">
                    {order.lines[0]?.title ?? order.id}
                  </strong>
                  <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium">
                    {order.status}
                  </span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {order.id} · {order.date}
                </p>
              </div>
              <span className="font-semibold tabular-nums">
                {order.checkout?.total}
              </span>
              <a
                href={
                  orderHrefs?.[order.id] ?? "/rbac/subjects/orders/" + order.id
                }
                target="_top"
                className={s.secondary}
              >
                {en ? "View order" : "Перейти к заказу"}
                <span className="sr-only"> №{order.id}</span>
                <ArrowUpRight aria-hidden size={16} />
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
