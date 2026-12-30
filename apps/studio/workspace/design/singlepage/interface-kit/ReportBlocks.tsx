import { useRef, useState } from "react";

import { CollectionToolbar } from "./Collections";
import { Button, kit, StatusPill, Surface } from "./primitives";

interface IMetric {
  title: string;
  value: string;
  note: string;
}
interface IChartValue {
  label: string;
  value: number;
}
interface IEvent {
  date: string;
  title: string;
  description: string;
}
interface IRecord {
  title: string;
  category: string;
  date: string;
  status: string;
  tone: React.ComponentProps<typeof StatusPill>["tone"];
}

const heading = "text-lg leading-6 font-semibold tracking-tight";
const caption = `text-sm leading-5 ${kit.muted}`;

export function Metrics({
  title,
  items,
}: {
  title: string;
  items: readonly IMetric[];
}) {
  return (
    <div>
      <h4 className={heading}>{title}</h4>
      <dl
        aria-label={title}
        className="mt-5 grid gap-5 [grid-template-columns:repeat(auto-fit,minmax(min(100%,10rem),1fr))]"
      >
        {items.map((item, index) => (
          <div key={index} className="grid content-start gap-1">
            <dt className={caption}>{item.title}</dt>
            <dd className="text-3xl font-semibold tracking-tight tabular-nums">
              {item.value}
            </dd>
            <dd className={`text-xs leading-5 ${kit.muted}`}>{item.note}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function ComparisonChart({
  title,
  unit,
  items,
}: {
  title: string;
  items: readonly IChartValue[];
  unit: string;
}) {
  const max = Math.max(...items.map((item) => item.value));
  return (
    <figure className="@container/chart">
      <figcaption className={heading}>
        {title}{" "}
        <span className={`text-sm font-normal tracking-normal ${kit.muted}`}>
          · {unit}
        </span>
      </figcaption>
      <dl className="mt-5 grid gap-4">
        {items.map(({ label, value }, index) => (
          <div
            key={index}
            className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1.5 text-sm @[24rem]/chart:grid-cols-[minmax(6rem,26%)_1fr_minmax(2rem,auto)]"
          >
            <dt>{label}</dt>
            <dd
              aria-hidden="true"
              className="order-last col-span-full h-2.5 overflow-hidden rounded-full bg-[var(--workspace-brand-background)] @[24rem]/chart:order-none @[24rem]/chart:col-span-1"
            >
              <div
                className={`h-full rounded-full ${value === max ? "bg-[var(--workspace-brand-primary)]" : "bg-[var(--workspace-brand-muted)]/60"}`}
                style={{ width: `${max ? (value / max) * 100 : 0}%` }}
              />
            </dd>
            <dd className="text-right font-semibold tabular-nums">
              {value.toLocaleString("ru-RU", { maximumSignificantDigits: 17 })}
            </dd>
          </div>
        ))}
      </dl>
    </figure>
  );
}

export function ActivityTimeline({
  title,
  items,
}: {
  title: string;
  items: readonly IEvent[];
}) {
  return (
    <div>
      <h4 className={heading}>{title}</h4>
      <ol className="mt-5">
        {items.map(({ title, description, date }, index) => (
          <li
            key={index}
            className="relative grid gap-1 pb-5 ps-6 last:pb-0 after:absolute after:start-[5px] after:top-4 after:bottom-0 after:w-px after:bg-[var(--workspace-brand-line)] last:after:hidden"
          >
            <span
              aria-hidden="true"
              className={`absolute top-1 size-[11px] rounded-full ${index === 0 ? "border-[3px] border-[var(--workspace-brand-accent)] bg-[var(--workspace-brand-on-accent)]" : "border-2 border-[var(--workspace-brand-line)]"}`}
            />
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <p className={kit.label}>{title}</p>
              <span className={`text-xs ${kit.muted}`}>{date}</span>
            </div>
            <p className={caption}>{description}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function FilteredList({
  title,
  items,
}: {
  title: string;
  items: readonly IRecord[];
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const categories = [...new Set(items.map((item) => item.category))];
  const matches = items.filter(
    (item) =>
      (!category || item.category === category) &&
      [item.title, item.date, item.category, item.status].some((value) =>
        value.toLowerCase().includes(query.trim().toLowerCase()),
      ),
  );
  return (
    <div className="@container/records grid min-w-0 gap-4">
      <div className="flex min-h-6 items-center justify-between gap-2 pointer-coarse:min-h-11">
        <div className="flex min-w-0 flex-col gap-x-3 @[16rem]/records:flex-row @[16rem]/records:items-center">
          <h4 className={heading}>{title}</h4>
          <span
            role="status"
            className={`shrink-0 text-xs tabular-nums ${kit.muted}`}
          >
            {matches.length} из {items.length}
          </span>
        </div>
        {(query || category) && (
          <Button
            variant="plain"
            className="shrink-0 text-xs"
            onClick={() => {
              setCategory("");
              setQuery("");
              input.current?.focus();
            }}
          >
            Сбросить
          </Button>
        )}
      </div>
      <CollectionToolbar
        categories={[
          { slug: "", label: "Все" },
          ...categories.map((label) => ({ slug: label, label })),
        ]}
        category={category}
        onCategoryChange={setCategory}
        query={query}
        onQueryChange={setQuery}
        searchLabel="Поиск по списку"
        searchRef={input}
      />
      <Surface>
        <table className="block w-full table-fixed border-collapse text-sm leading-5 @[34rem]/records:table">
          <caption className="sr-only">{title}</caption>
          <thead
            className={`block ${kit.tableHeader} @[34rem]/records:table-header-group`}
          >
            <tr className="flex min-h-11 items-center justify-between px-4 @[34rem]/records:table-row">
              <th
                scope="col"
                className="text-start font-medium @[34rem]/records:h-11 @[34rem]/records:ps-5"
              >
                Проект
              </th>
              <th
                scope="col"
                className="hidden w-24 text-start font-medium @[34rem]/records:table-cell"
              >
                Категория
              </th>
              <th
                scope="col"
                className="hidden w-24 text-start font-medium @[34rem]/records:table-cell"
              >
                Дата
              </th>
              <th
                scope="col"
                className="w-32 text-end font-medium @max-[16rem]/records:sr-only @[34rem]/records:pe-5"
              >
                Статус
              </th>
            </tr>
          </thead>
          <tbody className="block @[34rem]/records:table-row-group">
            {matches.map((item) => (
              <tr
                key={item.title}
                className={`grid items-center justify-items-start gap-2 px-4 py-4 @[16rem]/records:grid-cols-[minmax(0,1fr)_auto] @[34rem]/records:table-row ${kit.tableRow}`}
              >
                <th
                  scope="row"
                  className="min-w-0 text-start font-semibold [overflow-wrap:anywhere] @[34rem]/records:py-4 @[34rem]/records:ps-5 @[34rem]/records:pe-4"
                >
                  {item.title}
                  <span
                    className={`mt-0.5 block text-xs font-normal @[34rem]/records:hidden ${kit.muted}`}
                  >
                    {item.category} · {item.date}
                  </span>
                </th>
                <td
                  className={`hidden @[34rem]/records:table-cell ${kit.muted}`}
                >
                  {item.category}
                </td>
                <td
                  className={`hidden @[34rem]/records:table-cell ${kit.muted}`}
                >
                  {item.date}
                </td>
                <td className="text-end @[34rem]/records:pe-5">
                  <StatusPill tone={item.tone}>{item.status}</StatusPill>
                </td>
              </tr>
            ))}
            {!matches.length && (
              <tr
                className={`block @[34rem]/records:table-row ${kit.tableRow}`}
              >
                <td
                  colSpan={4}
                  className={`block p-5 text-center @[34rem]/records:table-cell ${caption}`}
                >
                  Совпадений нет. Измените запрос или сбросьте фильтры.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Surface>
    </div>
  );
}
