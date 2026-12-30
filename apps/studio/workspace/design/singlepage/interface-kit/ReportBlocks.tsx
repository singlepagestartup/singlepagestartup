import { useRef, useState } from "react";

import { Button, Icon, kit, StatusPill } from "./primitives";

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
  detail: string;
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
      [item.title, item.detail, item.category, item.status].some((value) =>
        value.toLowerCase().includes(query.trim().toLowerCase()),
      ),
  );
  return (
    <div className="@container/records">
      <div className="grid items-center gap-4 @[32rem]/records:grid-cols-[1fr_minmax(12rem,40%)]">
        <h4 className="text-2xl font-semibold tracking-tight">{title}</h4>
        <label className="relative">
          <span className="sr-only">Поиск по списку</span>
          <Icon
            name="magnifying-glass"
            size={16}
            className={`pointer-events-none absolute start-3.5 top-4 ${kit.muted}`}
          />
          <input
            ref={input}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className={`${kit.field} ps-10`}
            placeholder="Поиск"
          />
        </label>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {["", ...categories].map((value) => (
          <Button
            variant="quiet"
            key={value}
            aria-pressed={category === value}
            onClick={() => setCategory(value)}
            className="min-h-11 rounded-full px-3 font-medium aria-pressed:bg-[var(--workspace-brand-primary)] aria-pressed:text-[var(--workspace-brand-on-primary)] aria-pressed:enabled:hover:bg-[var(--workspace-brand-primary)] aria-pressed:enabled:hover:text-[var(--workspace-brand-on-primary)]"
          >
            {value || "Все"}
          </Button>
        ))}
        <span
          role="status"
          className={`ms-auto text-xs tabular-nums ${kit.muted}`}
        >
          {matches.length} из {items.length}
        </span>
        {query || category ? (
          <Button
            variant="plain"
            onClick={() => {
              setCategory("");
              setQuery("");
              input.current?.focus();
            }}
          >
            Сбросить
          </Button>
        ) : null}
      </div>
      <ul className="mt-4 divide-y divide-[var(--workspace-brand-line)] border-t border-[var(--workspace-brand-line)]">
        {matches.map((item, index) => (
          <li
            key={index}
            className="grid grid-cols-1 items-start justify-items-start gap-2 py-4 last:pb-0 @[15rem]/records:grid-cols-[minmax(0,1fr)_auto] @[15rem]/records:items-center"
          >
            <div className="grid min-w-0 gap-1">
              <p className={kit.label}>{item.title}</p>
              <p className={`text-xs ${kit.muted}`}>
                {item.category} · {item.detail}
              </p>
            </div>
            <div className="min-w-0 max-w-full @[15rem]/records:max-w-28 [&>span]:max-w-full [&>span]:whitespace-normal">
              <StatusPill tone={item.tone}>{item.status}</StatusPill>
            </div>
          </li>
        ))}
      </ul>
      {!matches.length && (
        <p className={`pt-6 pb-3 text-center ${caption}`}>
          Совпадений нет. Измените запрос или сбросьте фильтры.
        </p>
      )}
    </div>
  );
}
