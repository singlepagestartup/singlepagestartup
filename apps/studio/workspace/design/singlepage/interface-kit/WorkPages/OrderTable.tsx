import { useState } from "react";
import { Icon, kit, Surface } from "../primitives";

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
  minimumFractionDigits: 0,
});

export function OrderTable() {
  const [descending, setDescending] = useState<boolean>();
  const rows =
    descending === undefined
      ? orders
      : [...orders].sort((a, b) =>
          descending ? b.amount - a.amount : a.amount - b.amount,
        );

  return (
    <Surface className="@container/orders">
      <table className="block w-full table-fixed border-collapse text-sm leading-5 @[42rem]/orders:table">
        <caption className="sr-only">Заказы за май, суммы в рублях</caption>
        <thead className="block bg-[var(--workspace-brand-background)]/60 text-xs text-[var(--workspace-brand-muted)] @[42rem]/orders:table-header-group">
          <tr className="flex items-center justify-between px-4 @[42rem]/orders:table-row">
            <th
              scope="col"
              className="text-start font-medium @[42rem]/orders:w-[36%] @[42rem]/orders:pl-5"
            >
              Заказ
            </th>
            <th
              scope="col"
              className="hidden text-start font-medium @[42rem]/orders:table-cell"
            >
              Дата
            </th>
            <th
              scope="col"
              className="hidden text-start font-medium @[42rem]/orders:table-cell"
            >
              Статус
            </th>
            <th
              scope="col"
              className="hidden text-end font-medium @[42rem]/orders:table-cell"
            >
              Количество
            </th>
            <th
              scope="col"
              aria-sort={
                descending === undefined
                  ? "none"
                  : descending
                    ? "descending"
                    : "ascending"
              }
              className="text-end font-medium @[42rem]/orders:w-[21%] @[42rem]/orders:pr-5"
            >
              <button
                type="button"
                aria-label="Сортировать по сумме"
                className={`inline-flex min-h-11 cursor-pointer items-center gap-1 ${kit.textAction} ${kit.focus}`}
                onClick={() => setDescending(!descending)}
              >
                {descending === undefined ? (
                  <span className="grid">
                    <Icon name="caret-down" size={12} className="rotate-180" />
                    <Icon name="caret-down" size={12} className="-mt-1" />
                  </span>
                ) : (
                  <Icon
                    name="arrow-down"
                    size={12}
                    className={descending ? undefined : "rotate-180"}
                  />
                )}
                Сумма
              </button>
            </th>
          </tr>
        </thead>
        <tbody className="block @[42rem]/orders:table-row-group">
          {rows.map((order) => (
            <tr
              key={order.id}
              className="grid grid-cols-[minmax(0,1fr)_max-content] items-start gap-x-2 gap-y-1.5 border-t border-[var(--workspace-brand-line)] px-4 py-4 @[42rem]/orders:table-row"
            >
              <th
                scope="row"
                className="min-w-0 text-start font-normal @[42rem]/orders:py-4 @[42rem]/orders:pr-4 @[42rem]/orders:pl-5"
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`hidden size-10 shrink-0 place-items-center rounded-xl bg-[var(--workspace-brand-background)] @[42rem]/orders:grid ${kit.muted}`}
                  >
                    <Icon name="package" />
                  </span>
                  <span className="grid min-w-0 gap-0.5">
                    <span className="font-semibold">
                      <span className="@max-[15rem]/orders:sr-only">
                        Заказ{" "}
                      </span>
                      <span className="whitespace-nowrap">№{order.id}</span>
                    </span>
                    <span
                      className={`text-xs [overflow-wrap:anywhere] ${kit.muted}`}
                    >
                      {order.item}
                    </span>
                  </span>
                </div>
              </th>
              <td
                className={`col-start-1 row-start-2 text-xs @[42rem]/orders:text-sm ${kit.muted}`}
              >
                {order.date}
              </td>
              <td className="col-span-2 col-start-1 row-start-3">
                <span
                  className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${order.state === "Оплачен" ? "bg-[var(--workspace-brand-accent)]/20 text-[var(--workspace-brand-foreground)]/80" : `bg-[var(--workspace-brand-background)] ${kit.muted}`}`}
                >
                  {order.state}
                </span>
              </td>
              <td
                className={`col-start-2 row-start-2 text-end text-xs tabular-nums @[42rem]/orders:text-sm ${kit.muted}`}
              >
                <span className="whitespace-nowrap">{order.count} шт.</span>
              </td>
              <td className="col-start-2 row-start-1 min-w-0 text-end font-medium tabular-nums @[42rem]/orders:pr-5">
                <span className="inline-block whitespace-nowrap">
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
