import { useState } from "react";
import { Button, Icon, kit, Surface } from "../primitives";

const orders = [
  {
    id: "2436",
    date: "12 мая",
    state: "Оплачен",
    item: "Чашка для эспрессо",
    count: 2,
    amount: 3600,
  },
  {
    id: "2435",
    date: "10 мая",
    state: "В работе",
    item: "Набор посуды для ресторана",
    count: 15,
    amount: 1068000,
  },
  {
    id: "2434",
    date: "8 мая",
    state: "Оплачен",
    item: "Ваза с матовой глазурью",
    count: 1,
    amount: 8250,
  },
];

const currency = new Intl.NumberFormat("ru-RU", {
  style: "currency",
  currency: "RUB",
});

export function OrderTable() {
  const [descending, setDescending] = useState<boolean>();
  const [open, setOpen] = useState<string>();
  const rows =
    descending === undefined
      ? orders
      : [...orders].sort((a, b) =>
          descending ? b.amount - a.amount : a.amount - b.amount,
        );

  return (
    <Surface className="@container/orders">
      <table className="block w-full border-collapse text-sm @[38rem]/orders:table">
        <caption className="sr-only">Заказы за май, суммы в рублях</caption>
        <thead className="block bg-[var(--workspace-brand-background)] @[38rem]/orders:table-header-group">
          <tr className="flex justify-end @[38rem]/orders:table-row">
            {["Заказ", "Дата", "Статус", "Количество"].map((label, index) => (
              <th
                key={label}
                scope="col"
                className={`hidden px-4 py-3 font-semibold @[38rem]/orders:table-cell ${index === 3 ? "text-end" : "text-start"}`}
              >
                {label}
              </th>
            ))}
            <th
              scope="col"
              aria-sort={
                descending === undefined
                  ? "none"
                  : descending
                    ? "descending"
                    : "ascending"
              }
              className="px-4 py-1 text-end font-semibold"
            >
              <button
                type="button"
                aria-label="Сортировать по сумме"
                className={`inline-flex min-h-11 items-center gap-1 rounded-lg ${kit.focus}`}
                onClick={() => setDescending(!descending)}
              >
                <span className="@[38rem]/orders:hidden">
                  Сортировка по сумме
                </span>
                <span className="hidden @[38rem]/orders:inline">Сумма</span>
                <Icon
                  name={descending === undefined ? "caret-down" : "arrow-down"}
                  className={descending === false ? "rotate-180" : undefined}
                />
              </button>
            </th>
          </tr>
        </thead>
        <tbody className="block @[38rem]/orders:table-row-group">
          {rows.map((order) => (
            <tr
              key={order.id}
              className="grid gap-2 border-t border-[var(--workspace-brand-line)] px-4 py-3 @[38rem]/orders:table-row"
            >
              <th
                scope="row"
                className="text-start font-medium @[38rem]/orders:px-4 @[38rem]/orders:py-1"
              >
                <Button
                  variant="plain"
                  aria-label={`Заказ № ${order.id}`}
                  aria-expanded={open === order.id}
                  className="px-1 text-[var(--workspace-brand-foreground)]"
                  onClick={() =>
                    setOpen(open === order.id ? undefined : order.id)
                  }
                >
                  № {order.id}{" "}
                  <Icon
                    name="caret-down"
                    className={open === order.id ? "rotate-180" : undefined}
                  />
                </Button>
                {open === order.id && (
                  <p
                    className={`pb-3 text-xs font-normal [overflow-wrap:anywhere] ${kit.muted}`}
                  >
                    {order.item} × {order.count}
                  </p>
                )}
              </th>
              <td className="flex flex-wrap justify-between gap-2 @[38rem]/orders:table-cell @[38rem]/orders:px-4 @[38rem]/orders:py-3">
                <span className={`@[38rem]/orders:hidden ${kit.muted}`}>
                  Дата
                </span>
                {order.date}
              </td>
              <td className="flex flex-wrap justify-between gap-2 @[38rem]/orders:table-cell @[38rem]/orders:px-4 @[38rem]/orders:py-3">
                <span className={`@[38rem]/orders:hidden ${kit.muted}`}>
                  Статус
                </span>
                <span className="inline-flex items-center gap-1 whitespace-nowrap">
                  <Icon
                    name={order.state === "Оплачен" ? "check-circle" : "clock"}
                  />
                  {order.state}
                </span>
              </td>
              <td className="flex flex-wrap justify-between gap-2 text-end tabular-nums @[38rem]/orders:table-cell @[38rem]/orders:px-4 @[38rem]/orders:py-3">
                <span className={`@[38rem]/orders:hidden ${kit.muted}`}>
                  Количество
                </span>
                {order.count}
              </td>
              <td className="flex flex-wrap justify-between gap-2 text-end tabular-nums @[38rem]/orders:table-cell @[38rem]/orders:px-4 @[38rem]/orders:py-3">
                <span className={`@[38rem]/orders:hidden ${kit.muted}`}>
                  Сумма
                </span>
                <span className="ms-auto font-semibold [overflow-wrap:anywhere]">
                  {currency.format(order.amount)}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Surface>
  );
}
