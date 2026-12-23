"use client";
import { memo, useCallback, useRef, useEffect } from "react";
import { ArrowDown, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@sps/shared-ui-shadcn/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@sps/shared-ui-shadcn/table";
import { Tabs, TabsList, TabsTrigger } from "@sps/shared-ui-shadcn/tabs";
import type { IDiagnosticRow } from "@sps/shared-utils/diagnostics";
import { Chart, utcDate, utcTime } from "./Chart";
import { ColumnFilter, Filters, compact } from "./Filters";
import { Status } from "./Status";
import type { IDiagnosticsProps, ILogView } from "./interface";

export { DiagnosticSheet } from "./DiagnosticSheet";
export type { ILogView, ILogResult } from "./interface";

export const initialLogView: ILogView = {
  view: "events",
  explicitPeriod: false,
  query: { period: "hour" },
  cursors: [],
};
export function filterById(
  scope: "requestId" | "subjectId",
  query: string,
): ILogView {
  return { ...initialLogView, query: { scope, query, period: "retention" } };
}

interface IRowProps {
  row: IDiagnosticRow;
  selected: boolean;
  showDate: boolean;
  onOpen: (id: string, trigger?: HTMLElement) => void;
}
const EventRow = memo(function EventRow({
  row,
  selected,
  showDate,
  onOpen,
}: IRowProps) {
  return (
    <TableRow
      data-state={selected ? "selected" : undefined}
      className="cursor-pointer hover:bg-muted/70"
      onClick={(ev) =>
        onOpen(
          row.eventId,
          ev.detail === 0
            ? (ev.currentTarget.querySelector("button") ?? undefined)
            : undefined,
        )
      }
    >
      <TableCell className="pl-3">
        <Button
          type="button"
          className="h-9 w-auto flex-col items-start p-0 text-xs font-normal tabular-nums hover:bg-transparent pointer-coarse:min-h-11"
          variant="ghost"
          aria-label={row.summary + ", " + utcTime(row.occurredAt)}
        >
          {showDate && (
            <span className="text-[10px] leading-3 text-muted-foreground">
              {utcDate(row.occurredAt).split(",")[0]}
            </span>
          )}
          <time dateTime={row.occurredAt}>{utcTime(row.occurredAt)}</time>
        </Button>
      </TableCell>
      <TableCell>
        <Status value={row.status} />
      </TableCell>
      <TableCell className="hidden @lg:table-cell">
        <div className="flex items-center gap-2">
          {row.method && (
            <span className="text-[11px] font-medium text-muted-foreground">
              {row.method}
            </span>
          )}
          <span className="truncate" title={row.route}>
            {row.route ?? "—"}
          </span>
        </div>
      </TableCell>
      <TableCell className="truncate font-medium" title={row.summary}>
        {row.summary}
      </TableCell>
      <TableCell
        className="hidden truncate text-muted-foreground @4xl:table-cell"
        title={row.event}
      >
        {row.event}
      </TableCell>
      <TableCell>
        <ChevronRight size={14} className="text-muted-foreground" />
      </TableCell>
    </TableRow>
  );
});
export function Diagnostics({
  state,
  onChange,
  onRetry,
  summary,
  page,
  detail,
}: IDiagnosticsProps) {
  const { query, view, cursors } = state;
  const routes = view === "routes";
  const error = summary.error ?? ((!routes && page.error) || undefined);
  const loaded = routes ? summary.data : page.data;
  const blockingError =
    error &&
    (!loaded ||
      error.status === 401 ||
      error.status === 403 ||
      error.status === 400);
  const data = loaded ? summary.data : undefined;
  const rows = routes ? data?.routes : page.data?.events;
  const next = routes ? data?.nextCursor : page.data?.nextCursor;
  const facets = { state, onChange, summary: data };
  const latest = useRef({ state, onChange });
  latest.current = { state, onChange };
  const trigger = useRef<HTMLElement | undefined>(undefined);
  useEffect(() => {
    if (!state.selected && trigger.current) {
      trigger.current.focus({ preventScroll: true });
      trigger.current = undefined;
    }
  }, [state.selected]);
  const open = useCallback((selected: string, button?: HTMLElement) => {
    trigger.current = button;
    const current = latest.current;
    current.onChange({ ...current.state, selected });
  }, []);
  const refresh = () =>
    onChange({
      ...state,
      selected: undefined,
      cursors: [],
      query: { ...query, until: undefined, cursor: undefined, bin: undefined },
    });
  function navigate(forward: boolean) {
    const stack = [...cursors];
    const cursor = forward ? next : stack.pop();
    if (forward) stack.push(query.cursor);
    onChange({
      ...state,
      cursors: stack,
      query: { ...query, until: data?.until ?? page.data?.until, cursor },
    });
  }
  const start = cursors.length * (query.limit ?? 50);
  return (
    <section
      aria-label="Error log"
      lang="en"
      className="@container min-w-0 space-y-4 rounded-xl bg-background text-foreground"
    >
      <Chart state={state} onChange={onChange} summary={data} />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Tabs
          value={view}
          className="w-full @xl:w-auto"
          onValueChange={(value) =>
            onChange({
              ...state,
              view: value as ILogView["view"],
              cursors: [],
              query: { ...query, cursor: undefined },
            })
          }
        >
          <TabsList
            aria-label="Log view"
            className="h-auto gap-4 bg-transparent p-0"
          >
            {(["events", "routes"] as const).map((key) => (
              <TabsTrigger
                key={key}
                value={key}
                className="h-8 rounded-none border-b-2 border-transparent px-0 text-[13px] data-[state=active]:border-foreground data-[state=active]:font-semibold data-[state=active]:shadow-none pointer-coarse:min-h-11"
              >
                {key === "events" ? "Events" : "By route"}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <Filters
          {...facets}
          onRefresh={() => {
            refresh();
            onRetry();
          }}
        />
      </div>
      <div className="overflow-hidden rounded-xl border border-border [&_tr]:border-border">
        {error && !blockingError && (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 border-b px-3 py-1 text-xs"
          >
            Could not refresh the log. Showing the last available results.
            <Button
              type="button"
              className={compact}
              variant="ghost"
              onClick={onRetry}
            >
              Retry
            </Button>
          </div>
        )}
        {blockingError ? (
          <div role="alert" className="space-y-2 p-8 text-center text-sm">
            <p>
              {error.status === 401
                ? "Sign in to view the error log."
                : error.status === 403
                  ? "Administrator access required."
                  : error.status === 400
                    ? "Invalid search or expired page."
                    : "Error log unavailable."}
            </p>
            <Button
              type="button"
              variant="outline"
              className={compact}
              onClick={
                error.status === 400 ? () => onChange(initialLogView) : onRetry
              }
            >
              {error.status === 400 ? "Reset search and filters" : "Retry"}
            </Button>
          </div>
        ) : (
          <>
            <Table
              aria-label={routes ? "Errors by route" : "Error events"}
              className="w-full table-fixed text-left text-xs [&_td]:px-1.5 [&_td]:py-0 [&_th]:h-9 [&_th]:bg-muted [&_th]:px-1.5 [&_th]:py-0"
            >
              {routes ? (
                <>
                  <TableHeader>
                    <TableRow>
                      <TableHead>
                        <ColumnFilter column="route" {...facets} />
                      </TableHead>
                      <TableHead className="w-16">Events</TableHead>
                      <TableHead className="w-28 @sm:w-44">
                        Last error · UTC
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data?.routes.map((r) => (
                      <TableRow
                        key={r.route}
                        className="cursor-pointer"
                        onClick={() =>
                          onChange({
                            ...state,
                            view: "events",
                            cursors: [],
                            query: {
                              ...query,
                              cursor: undefined,
                              route: [r.route],
                            },
                          })
                        }
                      >
                        <TableCell>
                          <Button
                            type="button"
                            variant="ghost"
                            className="block h-9 truncate px-1 text-left text-xs font-normal"
                          >
                            {r.route === "none" ? "No route" : r.route}
                          </Button>
                        </TableCell>
                        <TableCell>{r.count}</TableCell>
                        <TableCell>
                          {utcDate(r.last).split(",")[0]} · {utcTime(r.last)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </>
              ) : (
                <>
                  <TableHeader>
                    <TableRow>
                      <TableHead
                        aria-sort="descending"
                        className="w-[70px] @lg:w-24"
                      >
                        <span className="flex items-center gap-1 pl-1">
                          Time <ArrowDown size={13} />
                        </span>
                      </TableHead>
                      <TableHead className="w-[72px] @lg:w-20">
                        <ColumnFilter column="status" {...facets} />
                      </TableHead>
                      <TableHead className="hidden w-[32%] @lg:table-cell">
                        <ColumnFilter column="route" {...facets} />
                      </TableHead>
                      <TableHead>
                        <ColumnFilter column="summary" {...facets} />
                      </TableHead>
                      <TableHead className="hidden w-[19%] @4xl:table-cell">
                        <ColumnFilter column="event" {...facets} />
                      </TableHead>
                      <TableHead className="w-7">
                        <span className="sr-only">Details</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {page.data?.events.map((row) => (
                      <EventRow
                        key={row.eventId}
                        row={row}
                        showDate={query.period !== "hour"}
                        selected={state.selected === row.eventId}
                        onOpen={open}
                      />
                    ))}
                  </TableBody>
                </>
              )}
            </Table>
            {!loaded && (
              <p
                role="status"
                className="p-8 text-center text-sm text-muted-foreground"
              >
                Loading events…
              </p>
            )}
            {loaded && !rows?.length && (
              <div role="status" className="space-y-2 p-8 text-center text-sm">
                <h3 className="font-semibold">
                  {data?.startedAt
                    ? "No matching events"
                    : "No events received"}
                </h3>
                <Button
                  type="button"
                  variant="outline"
                  className={compact}
                  onClick={() => onChange(initialLogView)}
                >
                  Reset search and filters
                </Button>
              </div>
            )}
            {loaded && !!(rows?.length || cursors.length) && (
              <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-3 py-1 text-xs text-muted-foreground">
                <span aria-live="polite">
                  {rows?.length ? start + 1 + "–" + (start + rows.length) : 0}
                  {routes
                    ? " routes"
                    : data
                      ? " of " + data.total + " events"
                      : " events"}
                </span>
                <div className="flex gap-1">
                  <Button
                    type="button"
                    disabled={!cursors.length}
                    className={compact}
                    variant="ghost"
                    onClick={() => navigate(false)}
                  >
                    <ChevronLeft size={13} />
                    Previous
                  </Button>
                  <Button
                    type="button"
                    disabled={!next}
                    className={compact}
                    variant="ghost"
                    onClick={() => navigate(true)}
                  >
                    Next
                    <ChevronRight size={13} />
                  </Button>
                </div>
              </footer>
            )}
          </>
        )}
      </div>
      {!blockingError && detail}
    </section>
  );
}
