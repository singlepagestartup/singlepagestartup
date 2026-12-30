import { ChevronRight } from "lucide-react";
import { Component as EcommerceModuleProduct } from "../../../../../../ecommerce/product";
import type { ReactNode } from "react";
import type { IOrder } from "./list/customer-default/interface";
export function OrderCard({
  order,
  href,
  children,
  language = "ru",
  onOpen,
}: {
  order: IOrder;
  href?: string;
  children?: ReactNode;
  language?: "ru" | "en";
  onOpen?: (id: string) => void;
}) {
  const title =
    (language === "en" ? "Order #" : "Заказ №") + order.id.slice(0, 8);
  return (
    <article className="min-w-0 rounded-2xl border border-border bg-card p-5 text-card-foreground">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold leading-6 tracking-tight">
            {href ? (
              <a
                id={"order-" + order.id}
                className="relative inline-flex items-center gap-1 after:absolute after:-inset-y-2.5 after:inset-x-0 rounded-lg hover:underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2"
                href={href}
                onClick={(event) => {
                  if (onOpen) {
                    event.preventDefault();
                    onOpen(order.id);
                  }
                }}
              >
                {title}
                <ChevronRight
                  aria-hidden
                  size={16}
                  className="shrink-0 text-muted-foreground"
                />
              </a>
            ) : (
              title
            )}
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
      {href && order.checkout?.total && (
        <footer className="flex min-w-0 flex-wrap items-baseline justify-between gap-3 border-t border-border pt-4">
          <span className="text-sm text-muted-foreground">
            {language === "en" ? "Order total" : "Сумма заказа"}
          </span>
          <strong className="text-end text-lg font-semibold tabular-nums [overflow-wrap:anywhere]">
            {order.checkout.total}
          </strong>
        </footer>
      )}
      {children}
    </article>
  );
}
