"use client";

import { variant, type IComponentProps } from "./interface";
import { useState } from "react";
import { ShoppingBag, ChevronRight, Search } from "lucide-react";
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
} from "@sps/shared-ui-shadcn/popover";
import {
  workspaceTable as table,
  WorkspaceNotice,
} from "../../../../shared/record-table";
import { s } from "../../../../shared/store-fields";
import { type IOrderLine } from "../../../../ecommerce/store/shared/store";

import { total } from "../../../../ecommerce/store/shared/order";
import { StoreOrderStatus } from "../../shared/StoreOrderStatus";
function Contents({ items, en }: { items: IOrderLine[]; en: boolean }) {
  const [open, set] = useState(false);
  const first = items[0];
  if (!first) return <span>—</span>;
  const label = (
    <>
      <span className="truncate">{first.title}</span>
      <span className="shrink-0 text-muted-foreground">× {first.quantity}</span>
    </>
  );
  if (items.length === 1)
    return <span className="flex min-w-0 items-center gap-1">{label}</span>;
  return (
    <Popover open={open} onOpenChange={set}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="relative z-10 flex min-h-10 min-w-0 cursor-pointer items-center gap-1 text-start"
          onPointerEnter={(e) => {
            if (e.pointerType === "mouse") set(true);
          }}
          onPointerLeave={(e) => {
            if (e.pointerType === "mouse") set(false);
          }}
          onFocus={() => set(true)}
          onBlur={() => set(false)}
          onClick={(e) => {
            e.preventDefault();
            set(true);
          }}
        >
          {label}
          <span className="ms-1 shrink-0 rounded-lg bg-primary/40 px-2 py-1 text-xs font-semibold">
            +{items.length - 1}
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        className="pointer-events-none grid w-80 max-w-[90vw] gap-3 rounded-xl bg-card text-sm text-foreground"
        onOpenAutoFocus={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => e.preventDefault()}
      >
        <strong>{en ? "Order items" : "Состав заказа"}</strong>
        {items.map((x) => (
          <div key={x.id} className="flex min-w-0 items-center gap-2">
            {x.photo && (
              <img
                alt=""
                src={x.photo}
                className="size-9 rounded-lg object-cover"
              />
            )}
            <span className="min-w-0 flex-1 break-words">{x.title}</span>
            <span>× {x.quantity}</span>
          </div>
        ))}
      </PopoverContent>
    </Popover>
  );
}
export function Component({ data, en, navigate, customer }: IComponentProps) {
  const [query, set] = useState("");
  const all = data.orders.filter((o) => !customer || o.customer === customer);
  const rows = all.filter((o) =>
    [o.id, o.customer, ...o.items.map((x) => x.title)]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const title = customer
    ? en
      ? "Customer orders"
      : "Заказы клиента"
    : en
      ? "Orders"
      : "Заказы";
  const grid =
    "grid min-w-0 items-center gap-x-4 gap-y-1 px-5 grid-cols-[minmax(0,1fr)_auto] lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1.55fr)_minmax(0,0.85fr)_minmax(0,1fr)_minmax(0,1fr)_1rem]";
  const search = en
    ? "Search by order, customer or item"
    : "Заказ, клиент или позиция";
  return (
    <section
      data-module="ecommerce"
      data-model="order"
      data-variant={variant}
      data-ds-block="ecommerce.order.store-list"
      className="grid min-w-0 gap-4"
    >
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 className={s.title}>{title}</h2>
        <label className="relative w-full sm:w-80">
          <Search
            className="absolute start-3 top-4 size-4 text-muted-foreground"
            aria-hidden
          />
          <input
            aria-label={search}
            placeholder={search}
            type="search"
            className={s.field + " pl-10"}
            value={query}
            onChange={(e) => set(e.target.value)}
          />
        </label>
      </header>
      {!rows.length ? (
        <WorkspaceNotice
          icon={ShoppingBag}
          title={
            all.length
              ? en
                ? "No matches"
                : "Ничего не найдено"
              : en
                ? "No orders yet."
                : "Заказов пока нет."
          }
          action={
            all.length
              ? {
                  label: en ? "Clear search" : "Сбросить поиск",
                  onClick: () => set(""),
                }
              : undefined
          }
        />
      ) : (
        <div className={table.card}>
          <div
            className={grid + " hidden py-3 lg:grid " + table.header}
            aria-hidden
          >
            {(en
              ? ["Order", "Items", "Date", "Status", "Total"]
              : ["Заказ", "Состав", "Дата", "Статус", "Сумма"]
            ).map((x) => (
              <span className="last:text-end" key={x}>
                {x}
              </span>
            ))}
          </div>
          <ul aria-label={title} className="divide-y divide-border">
            {rows.map((order) => {
              const items = order.items;
              return (
                <li
                  key={order.id}
                  data-module="ecommerce"
                  data-model="order"
                  data-id={order.id}
                  data-variant={variant}
                  className={
                    grid +
                    " group relative py-4 text-sm hover:bg-muted focus-within:bg-muted"
                  }
                >
                  <button
                    type="button"
                    className="flex min-w-0 cursor-pointer items-center gap-3 text-start after:absolute after:inset-0 focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-ring"
                    onClick={() => navigate("orderDetail", order.id)}
                  >
                    <span className={table.icon + " hidden sm:grid"}>
                      <ShoppingBag size={18} />
                    </span>
                    <span className="grid min-w-0 gap-1 [overflow-wrap:anywhere]">
                      <strong>№{order.id}</strong>
                      <span className="text-xs text-muted-foreground">
                        {order.customer}
                      </span>
                    </span>
                  </button>
                  <Contents items={items} en={en} />
                  <span className="col-start-1 text-xs text-muted-foreground lg:col-start-auto">
                    {new Date(order.date).toLocaleDateString(
                      en ? "en-GB" : "ru-RU",
                      {
                        dateStyle: "medium",
                        timeZone: "UTC",
                      },
                    )}
                  </span>
                  <span className="col-start-2 row-start-1 text-end lg:col-start-auto lg:row-start-auto lg:text-start">
                    <StoreOrderStatus state={order.state} en={en} />
                  </span>
                  <span className="col-start-2 row-start-2 text-end font-semibold tabular-nums lg:col-start-auto lg:row-start-auto">
                    {total(items, en)}
                  </span>
                  <ChevronRight
                    aria-hidden
                    size={16}
                    className="hidden text-muted-foreground lg:block"
                  />
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
