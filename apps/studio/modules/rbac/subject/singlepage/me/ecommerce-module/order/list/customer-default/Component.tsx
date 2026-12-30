import { PackageOpen } from "lucide-react";
import type { IComponentProps } from "./interface";
import { OrderCard } from "../../OrderCard";
export function Component(props: IComponentProps) {
  return (
    <div
      data-module="rbac"
      data-model="subject"
      data-variant="me-ecommerce-module-order-list-customer-default"
      className="grid min-w-0 gap-5"
    >
      {props.orders.length ? (
        <ul className="grid min-w-0 gap-4">
          {props.orders.map((order) => (
            <li className="min-w-0" key={order.id}>
              <OrderCard
                order={order}
                language={props.language}
                onOpen={props.onOpen}
                href={props.detailHrefs[order.id]}
              />
            </li>
          ))}
        </ul>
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
