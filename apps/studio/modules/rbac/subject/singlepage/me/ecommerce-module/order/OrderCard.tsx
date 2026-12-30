import { Component as EcommerceModuleProduct } from "../../../../../../ecommerce/product";
import type { ReactNode } from "react";
import type { IOrder } from "./list/customer-default/interface";
export function OrderCard({
  order,
  children,
  language = "ru",
}: {
  order: IOrder;
  children?: ReactNode;
  language?: "ru" | "en";
}) {
  const title =
    (language === "en" ? "Order #" : "Заказ №") + order.id.slice(0, 8);
  return (
    <article className="min-w-0 rounded-2xl border border-border bg-card p-5 text-card-foreground">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold leading-6 tracking-tight">
            {title}
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">{order.date}</p>
        </div>
        <span className="max-w-full rounded-full bg-muted px-3 py-1 text-xs font-medium [overflow-wrap:anywhere]">
          {order.status}
        </span>
      </header>
      {order.lines.length ? (
        <ul className="mt-4 divide-y divide-border border-t border-border">
          {order.lines.map((line) => (
            <li key={line.id}>
              <EcommerceModuleProduct
                variant="customer-order-line"
                data={{
                  id: line.productId,
                  title: { [language]: line.title },
                  slug: line.slug,
                }}
                language={language}
                quantity={line.quantity}
                priceLabel={line.priceLabel}
                coverUrl={line.coverUrl}
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground">
          {language === "en"
            ? "Order items unavailable."
            : "Состав заказа не сохранился."}
        </p>
      )}
      {children}
    </article>
  );
}
