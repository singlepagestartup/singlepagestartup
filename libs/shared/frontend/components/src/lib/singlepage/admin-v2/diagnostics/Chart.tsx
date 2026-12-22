"use client";
import { useState } from "react";
import type { IDiagnosticSummary } from "@sps/shared-utils/diagnostics";
import { Tabs, TabsList, TabsTrigger } from "@sps/shared-ui-shadcn/tabs";
import type { ILogView } from "./interface";

const groups = [
  ["server", "5xx", "bg-destructive dark:bg-[#e9b4bd]"],
  ["client", "4xx", "bg-default dark:bg-[#c4cdd3]"],
  ["other", "No status", "bg-default-muted-foreground dark:bg-[#5b6870]"],
] as const;
const periods = { hour: "1 hour", day: "24 hours", retention: "14 days" };
export const selectedTab =
  "data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:font-semibold data-[state=active]:shadow-none";
export const utcDate = (time: string) =>
  new Date(time).toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
export const utcTime = (time: string) =>
  new Date(time).toISOString().slice(11, 19);
interface IChartProps {
  summary?: IDiagnosticSummary;
  state: ILogView;
  onChange: (view: ILogView) => void;
}
export function Chart({ summary, state, onChange }: IChartProps) {
  const [hover, setHover] = useState<number>();
  const { period, bin } = state.query;
  const bins = summary?.bins ?? [];
  const counts = bins.map((b) => b.server + b.client + b.other);
  const max = Math.max(2, Math.ceil(Math.max(0, ...counts) / 2) * 2);
  const number = counts.reduce((sum, n) => sum + n, 0);
  const label = (time: string) =>
    period === "retention"
      ? utcDate(time).split(",")[0] + " " + utcTime(time).slice(0, 5)
      : utcTime(time).slice(0, 5);
  const focus = hover == null ? undefined : bins[hover];
  return (
    <section aria-label="Errors over time">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Error log</h2>
          <p className="mt-1 text-xs text-muted-foreground" aria-live="polite">
            {summary ? (
              <>
                {number.toLocaleString("en-US")}{" "}
                {number === 1 ? "event" : "events"} ·{" "}
                {bins[0] && utcDate(bins[0].start) !== utcDate(summary.until)
                  ? utcDate(bins[0].start) + " – "
                  : ""}
                {utcDate(summary.until)} · UTC
              </>
            ) : (
              "Events · UTC"
            )}
          </p>
        </div>
        {summary && (
          <div className="order-last flex w-full flex-wrap gap-3 text-xs text-muted-foreground @3xl:order-none @3xl:w-auto">
            {groups.map(([k, name, color]) => (
              <span key={k} className="flex items-center gap-1.5">
                <i className={"size-2.5 rounded-[3px] " + color} />
                {name}{" "}
                <b className="font-semibold tabular-nums text-foreground">
                  {bins
                    .reduce((sum, b) => sum + b[k], 0)
                    .toLocaleString("en-US")}
                </b>
              </span>
            ))}
          </div>
        )}
        <Tabs
          value={period}
          onValueChange={(value) => {
            const next = value as keyof typeof periods;
            onChange({
              ...state,
              explicitPeriod: true,
              cursors: [],
              query: {
                ...state.query,
                period: next,
                until: undefined,
                cursor: undefined,
                bin: undefined,
              },
            });
          }}
        >
          <TabsList
            aria-label="Time range"
            className="h-auto rounded-lg p-[3px]"
          >
            {Object.entries(periods).map(([v, name]) => (
              <TabsTrigger
                key={v}
                value={v}
                className={
                  "h-[26px] rounded-md px-2.5 text-xs pointer-coarse:min-h-11 " +
                  selectedTab
                }
              >
                {name}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>
      {!summary && (
        <div aria-hidden className="my-6 h-24 rounded bg-muted/40" />
      )}
      {summary && bins.length > 0 && (
        <div className="relative mt-6 mr-2 mb-7 ml-10 h-24 text-[11px] tabular-nums text-muted-foreground">
          {[max, max / 2, 0].map((n, i) => (
            <div
              key={n}
              className={
                "absolute inset-x-0 border-b border-border " +
                (i !== 2 ? "border-dashed" : "")
              }
              style={{ top: 50 * i + "%" }}
            >
              <span className="absolute right-full -translate-y-1/2 pr-2">
                {Intl.NumberFormat("en-US", { notation: "compact" }).format(n)}
              </span>
            </div>
          ))}
          <div className="absolute inset-0 flex">
            {bins.map((b, i) => {
              const title = label(b.start) + " – " + label(b.end);
              return (
                <button
                  key={b.start}
                  type="button"
                  className="group relative flex min-w-0 flex-1 items-end justify-center px-px hover:bg-muted @lg:px-0.5 aria-pressed:bg-muted disabled:cursor-default"
                  aria-label={
                    title +
                    " UTC, " +
                    groups.map(([k, g]) => g + " " + b[k]).join(", ")
                  }
                  aria-pressed={i === bin}
                  disabled={!counts[i]}
                  onMouseEnter={() => setHover(i)}
                  onMouseLeave={() => setHover(undefined)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(undefined)}
                  onClick={() =>
                    onChange({
                      ...state,
                      cursors: [],
                      query: {
                        ...state.query,
                        until: summary.until,
                        bin: i === bin ? undefined : i,
                        cursor: undefined,
                      },
                    })
                  }
                >
                  <span
                    className={
                      "flex w-full flex-col-reverse overflow-hidden rounded-t-[3px] group-hover:opacity-100 " +
                      (bin != null && i !== bin ? "opacity-30" : "")
                    }
                    style={{ height: (counts[i] / max) * 100 + "%" }}
                  >
                    {groups.map(([k, , style]) => (
                      <span key={k} className={style} style={{ flex: b[k] }} />
                    ))}
                  </span>
                  {i === bin && (
                    <span className="absolute inset-x-0 -bottom-1 h-[3px] rounded-full bg-primary" />
                  )}
                </button>
              );
            })}
          </div>
          <div className="absolute inset-x-0 top-full mt-1 flex justify-between">
            {[0, 1, 2, 3, 4].map((n) => (
              <span
                key={n}
                className={
                  n === 1 || n === 3
                    ? "hidden @lg:inline"
                    : n === 2 && period === "retention"
                      ? "hidden @sm:inline"
                      : ""
                }
              >
                {label(
                  n === 4
                    ? summary.until
                    : bins[Math.floor((n * bins.length) / 4)].start,
                )}
              </span>
            ))}
          </div>
          {focus && hover != null && (
            <div
              role="tooltip"
              className="pointer-events-none absolute -top-5 z-10 w-48 -translate-x-1/2 rounded-lg bg-foreground px-3 py-2 text-xs text-background shadow"
              style={{
                left:
                  "clamp(6rem, " +
                  ((hover + 0.5) * 100) / bins.length +
                  "%, 100% - 6rem)",
              }}
            >
              <p>
                {label(focus.start)} – {label(focus.end)}
              </p>
              <div className="mt-1 flex justify-between text-[11px]">
                {groups.map(([k, name]) => (
                  <span key={k}>
                    {name} <b>{focus[k]}</b>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
      {summary?.startedAt && (
        <div className="mt-2 flex flex-wrap items-center gap-x-3 text-[11px] text-muted-foreground">
          <span>
            Coverage from {utcDate(summary.startedAt)} ·{" "}
            {utcTime(summary.startedAt)} UTC
          </span>
          {summary.lastDeliveryAt && (
            <span>
              Last delivery {utcDate(summary.lastDeliveryAt)} ·{" "}
              {utcTime(summary.lastDeliveryAt)} UTC
            </span>
          )}
          {summary.gapAt && (
            <span role="alert">
              Coverage gap at {utcDate(summary.gapAt)} ·{" "}
              {utcTime(summary.gapAt)} UTC
            </span>
          )}
        </div>
      )}
    </section>
  );
}
