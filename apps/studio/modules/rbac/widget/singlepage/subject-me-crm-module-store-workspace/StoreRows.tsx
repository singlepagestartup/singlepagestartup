import { useState, type ReactNode } from "react";
import { ChevronRight, Search } from "lucide-react";
import { settingsFormStyles as styles } from "@sps/shared-ui-shadcn/form/styles";
import { twMerge } from "tailwind-merge";

import { variant } from "./interface";

interface IStoreRow {
  id: string;
  title: string;
  hint?: string;
  value?: ReactNode;
  date?: string;
  amount?: string;
  icon?: ReactNode;
  open?: () => void;
}
interface IStoreRowsProps {
  en: boolean;
  title: string;
  label: string;
  valueLabel?: string;
  amountLabel?: string;
  record?: { module: "crm" | "ecommerce" | "rbac"; model: string };
  placeholder?: string;
  empty: string;
  action?: ReactNode;
  rows: IStoreRow[];
}

export function StoreRows({
  en,
  title,
  label,
  valueLabel,
  amountLabel,
  record,
  placeholder,
  empty,
  action,
  rows,
}: IStoreRowsProps) {
  const [query, setQuery] = useState("");
  const dateLabel = en ? "Date" : "Дата";
  const hasDate = !!rows[0]?.date;
  const columns = hasDate
    ? amountLabel
      ? "sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,1fr)_1rem]"
      : "sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1.1fr)_1rem]"
    : valueLabel
      ? "sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_1rem]"
      : "sm:grid-cols-[minmax(0,1fr)_auto]";
  const filtered = rows.filter((row) =>
    [row.title, row.hint].some((text) =>
      text?.toLowerCase().includes(query.trim().toLowerCase()),
    ),
  );
  return (
    <section className="grid min-w-0 gap-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 className={styles.title}>{title}</h2>
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          {placeholder && (
            <label className="relative min-w-0 w-full sm:w-72">
              <Search
                aria-hidden
                size={16}
                className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-muted-foreground"
              />
              <input
                type="search"
                aria-label={placeholder}
                placeholder={placeholder}
                value={query}
                onChange={(event) => setQuery(event.currentTarget.value)}
                className={twMerge(styles.field, "ps-10")}
              />
            </label>
          )}
          {action}
        </div>
      </header>
      <div className="min-w-0 overflow-hidden rounded-2xl border border-border bg-card">
        {filtered.length > 0 ? (
          <>
            <div
              aria-hidden
              className={
                columns +
                " hidden items-center gap-4 border-b border-border bg-muted/40 px-5 py-3 text-xs font-medium text-muted-foreground sm:grid"
              }
            >
              <span>{label}</span>
              {hasDate && <span>{dateLabel}</span>}
              {valueLabel && <span className="text-end">{valueLabel}</span>}
              {amountLabel && <span className="text-end">{amountLabel}</span>}
            </div>
            <ul className="divide-y divide-border" aria-label={title}>
              {filtered.map((row) => {
                const content = (
                  <>
                    <span className="flex min-w-0 items-center gap-3">
                      {row.icon && (
                        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground">
                          {row.icon}
                        </span>
                      )}
                      <span className="grid min-w-0 gap-0.5">
                        <span className="font-semibold">{row.title}</span>
                        {row.hint && (
                          <span className="text-xs text-muted-foreground">
                            {row.hint}
                          </span>
                        )}
                      </span>
                    </span>
                    {row.date && (
                      <time
                        className="col-start-1 text-xs tabular-nums text-muted-foreground sm:col-start-auto sm:text-sm"
                        dateTime={row.date}
                      >
                        {new Intl.DateTimeFormat(en ? "en-GB" : "ru-RU", {
                          dateStyle: "medium",
                          timeZone: "UTC",
                        }).format(new Date(row.date))}
                      </time>
                    )}
                    {row.value !== undefined && (
                      <span className="col-start-1 text-sm tabular-nums sm:col-start-auto sm:text-end">
                        {valueLabel && (
                          <span className="text-muted-foreground sm:sr-only">
                            {valueLabel}{" "}
                          </span>
                        )}
                        {row.value}
                      </span>
                    )}
                    {row.amount && (
                      <span className="col-start-1 tabular-nums sm:col-start-auto sm:text-end">
                        <span className="text-muted-foreground sm:sr-only">
                          {amountLabel}{" "}
                        </span>
                        {row.amount}
                      </span>
                    )}
                    {row.open && (
                      <ChevronRight
                        className="col-start-2 row-start-1 self-center text-muted-foreground sm:col-start-auto sm:row-start-auto"
                        aria-hidden
                        size={16}
                      />
                    )}
                  </>
                );
                const base =
                  "grid w-full min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-5 py-4 text-start text-sm [overflow-wrap:anywhere] " +
                  columns;
                return (
                  <li
                    key={row.id}
                    data-module={record?.module}
                    data-model={record?.model}
                    data-id={record ? row.id : undefined}
                    data-variant={record ? variant : undefined}
                  >
                    {row.open ? (
                      <button
                        type="button"
                        className={
                          base +
                          " cursor-pointer transition-colors hover:bg-muted/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                        }
                        onClick={row.open}
                      >
                        {content}
                      </button>
                    ) : (
                      <div className={base}>{content}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        ) : (
          <div className="grid justify-items-center gap-2 p-8 text-center text-sm text-muted-foreground">
            <p role="status">
              {rows.length
                ? en
                  ? "No matches."
                  : "Ничего не найдено."
                : empty}
            </p>
            {rows.length > 0 && (
              <button
                type="button"
                className={styles.plain}
                onClick={() => setQuery("")}
              >
                {en ? "Clear search" : "Сбросить поиск"}
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
