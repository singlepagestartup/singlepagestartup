import { variant, type IComponentProps } from "./interface";
import { ArrowUpRight, Kanban, Package, ShoppingBag } from "lucide-react";
export function Component({ data, en, navigate }: IComponentProps) {
  const totals = [
    [
      "products",
      en ? "Offers" : "Предложения",
      data.products.length,
      Package,
      "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200",
    ],
    [
      "orders",
      en ? "Orders" : "Заказы",
      data.orders.length,
      ShoppingBag,
      "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200",
    ],
    [
      "tasks",
      en ? "Tasks" : "Задачи",
      data.crm.tasks.length,
      Kanban,
      "bg-primary/25 text-foreground",
    ],
  ] as const;
  return (
    <section
      data-module="ecommerce"
      data-model="store"
      data-variant={variant}
      data-ds-block="ecommerce.store.store-overview"
      data-id={data.company.id}
      aria-label={en ? "Store totals" : "Показатели магазина"}
      className="grid min-w-0 gap-3 sm:grid-cols-3 sm:gap-4"
    >
      {totals.map(([key, label, total, Icon, color]) => (
        <button
          key={key}
          type="button"
          className="group grid min-w-0 cursor-pointer gap-5 rounded-2xl border border-border bg-card p-5 text-start text-card-foreground transition-[border-color,box-shadow] duration-150 hover:border-foreground/30 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none sm:gap-6 sm:p-6"
          onClick={() => navigate(key)}
        >
          <span className="flex items-center gap-2.5 text-sm font-semibold">
            <span
              className={
                "grid size-9 shrink-0 place-items-center rounded-xl " + color
              }
            >
              <Icon aria-hidden size={18} />
            </span>
            <span className="flex-1">{label}</span>
            <ArrowUpRight
              aria-hidden
              size={16}
              className="text-muted-foreground group-hover:text-foreground"
            />
          </span>
          <span className="text-4xl font-semibold tracking-tight tabular-nums">
            {total}
          </span>
        </button>
      ))}
    </section>
  );
}
