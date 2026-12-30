import { PackageOpen } from "lucide-react";
import { OrderCard } from "../../OrderCard";
import type { IComponentPropsExtended } from "./interface";
export function Component(props: IComponentPropsExtended) {
  const ru = props.language === "ru";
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
        <ul className="grid min-w-0 gap-4">
          {props.ecommerceModuleOrders.map((order) => (
            <li key={order.id} className="min-w-0">
              <OrderCard
                ecommerceModuleOrder={order}
                language={props.language}
                href={`${base}/${order.id}`}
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
            {ru ? "Заказов пока нет." : "No orders yet."}
          </p>
          <p className="text-sm text-muted-foreground">
            {ru
              ? "Здесь появятся ваши покупки и чеки."
              : "Your purchases and receipts will appear here."}
          </p>
        </div>
      )}
      {props.pagination}
    </div>
  );
}
