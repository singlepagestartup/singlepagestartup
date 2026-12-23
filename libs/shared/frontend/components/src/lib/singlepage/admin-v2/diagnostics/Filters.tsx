"use client";
import { useEffect, useState } from "react";
import { ChevronDown, RefreshCw, Search, X } from "lucide-react";
import { Button } from "@sps/shared-ui-shadcn/button";
import { Input } from "@sps/shared-ui-shadcn/input";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuCheckboxItem,
} from "@sps/shared-ui-shadcn/dropdown-menu";
import {
  diagnosticValues,
  matchesDiagnosticValue,
  type DiagnosticSelection,
  type IDiagnosticQuery,
  type IDiagnosticSummary,
} from "@sps/shared-utils/diagnostics";
import type { ILogView, Column } from "./interface";

const columns: Column[] = ["status", "route", "summary", "event"];
const labels = {
  status: "Status",
  route: "Request",
  summary: "Error",
  event: "Event type",
};
export const compact =
  "h-8 w-auto gap-1.5 rounded-lg px-2.5 text-xs pointer-coarse:min-h-11";
const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

interface IFilters {
  state: ILogView;
  onChange: (next: ILogView) => void;
  summary?: IDiagnosticSummary;
}
function name(column: Column, value: string) {
  return value === "none"
    ? column === "status"
      ? "No status"
      : "No route"
    : value;
}
export function ColumnFilter({
  state,
  onChange,
  summary,
  column,
  outline,
}: IFilters & { column: Column; outline?: boolean }) {
  const options = summary?.facets[column] ?? [];
  const selected = state.query[column];
  const values = diagnosticValues(selected);
  const change = (next: DiagnosticSelection | undefined) =>
    onChange({
      ...state,
      cursors: [],
      query: {
        ...state.query,
        cursor: undefined,
        bin: undefined,
        [column]: next,
      },
    });
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          aria-label={"Filter by " + labels[column]}
          variant={outline ? "outline" : "ghost"}
          className={
            outline
              ? compact + " w-full justify-between"
              : compact + " -ml-1 px-1 font-medium"
          }
        >
          {labels[column]}
          {selected && <span className="size-1.5 rounded-full bg-current" />}
          <ChevronDown size={13} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        collisionPadding={8}
        className="max-h-[min(60vh,24rem)] w-64 max-w-[calc(100vw-16px)] overflow-auto"
      >
        <DropdownMenuLabel className="text-xs text-muted-foreground">
          {labels[column]}
        </DropdownMenuLabel>
        <div className="flex items-center gap-1">
          <DropdownMenuItem
            className="text-xs"
            onSelect={(ev) => {
              ev.preventDefault();
              change(undefined);
            }}
          >
            All
          </DropdownMenuItem>
          <DropdownMenuItem
            className="text-xs"
            onSelect={(ev) => {
              ev.preventDefault();
              change([]);
            }}
          >
            None
          </DropdownMenuItem>
          {column === "status" && (
            <DropdownMenuItem
              className="ml-auto border text-xs"
              onSelect={() => change(["500", "none"])}
            >
              500 + no status
            </DropdownMenuItem>
          )}
        </div>
        <DropdownMenuSeparator />
        {options.length === 100 && (
          <p className="px-2 py-1 text-xs text-muted-foreground">
            Up to 100 values shown
          </p>
        )}
        {options.map(({ value, count }) => (
          <DropdownMenuCheckboxItem
            key={value}
            className="gap-2 text-xs pointer-coarse:min-h-11"
            checked={matchesDiagnosticValue(selected, value)}
            onSelect={(e) => e.preventDefault()}
            onCheckedChange={(include) => {
              const inclusive = Array.isArray(selected);
              const next =
                include === inclusive
                  ? [...values, value]
                  : values.filter((v) => v !== value);
              if (inclusive) change(next);
              else change(next.length ? { exclude: next } : undefined);
            }}
          >
            <span className="min-w-0 break-words">{name(column, value)}</span>
            <span className="ml-auto text-muted-foreground">{count}</span>
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
export function Filters({
  state,
  onChange,
  summary,
  onRefresh,
}: IFilters & { onRefresh: () => void }) {
  const { query } = state;
  const [draft, setDraft] = useState(query.query ?? "");
  const [open, setOpen] = useState(false);
  const [invalid, setInvalid] = useState(false);
  useEffect(() => {
    setDraft(query.query ?? "");
    setInvalid(false);
  }, [query.query]);
  const active = columns.filter((key) => query[key] != null);
  function search(text: string, commit = false) {
    setDraft(text);
    const value = text.toLowerCase().trim();
    setInvalid(commit && !!value && !uuid.test(value));
    if (value && !uuid.test(value)) return;
    if ((query.query ?? "") === value) return;
    const period = state.explicitPeriod
      ? query.period
      : value
        ? "retention"
        : "hour";
    onChange({
      ...state,
      cursors: [],
      query: {
        ...query,
        scope: "both",
        query: value || undefined,
        period,
        cursor: undefined,
        bin: undefined,
        until: undefined,
      },
    });
  }
  function clear(patch: Partial<IDiagnosticQuery>) {
    onChange({
      ...state,
      cursors: [],
      query: { ...query, cursor: undefined, ...patch },
    });
  }
  const bin = query.bin != null ? summary?.bins[query.bin] : undefined;
  return (
    <div className="contents">
      <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
        <div className="relative min-w-0 flex-1 @xl:max-w-[350px]">
          <Search
            size={15}
            className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            aria-label="Request ID or subject ID"
            placeholder="Request ID or subject ID"
            aria-invalid={invalid}
            value={draft}
            onChange={(ev) => search(ev.target.value)}
            onKeyDown={(ev) => {
              if (ev.key === "Enter") {
                ev.preventDefault();
                search(draft, true);
              }
            }}
            className={
              "h-8 rounded-lg pl-8 text-xs pointer-coarse:min-h-11 pointer-coarse:text-base " +
              (draft ? "pr-9" : "pr-1")
            }
          />
          {draft && (
            <Button
              type="button"
              variant="ghost"
              aria-label="Clear search"
              onClick={() => search("")}
              className="absolute right-0 top-0 h-full w-8 px-1"
            >
              <X size={14} />
            </Button>
          )}
        </div>
        <Button
          type="button"
          variant="outline"
          aria-expanded={open}
          className={compact}
          onClick={() => setOpen(!open)}
        >
          Filters
          {active.length > 0 && (
            <span className="rounded bg-primary px-1 text-primary-foreground">
              {active.length}
            </span>
          )}
          <ChevronDown size={14} />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Refresh events"
          className="size-8 pointer-coarse:size-11"
          onClick={onRefresh}
        >
          <RefreshCw size={15} />
        </Button>
      </div>
      {invalid && (
        <p role="alert" className="w-full text-right text-xs text-destructive">
          Enter a full request ID or subject ID.
        </p>
      )}
      {open && (
        <div className="grid w-full grid-cols-2 gap-2 @xl:grid-cols-4">
          {columns.map((column) => (
            <ColumnFilter
              key={column}
              {...{ state, onChange, summary, column }}
              outline
            />
          ))}
        </div>
      )}
      {(active.length > 0 ||
        query.bin != null ||
        query.scope === "subjectId" ||
        query.scope === "requestId") && (
        <div className="flex w-full flex-wrap gap-2 text-xs">
          {query.query && query.scope !== "both" && (
            <span className="rounded-md bg-muted px-2 py-1">
              {query.scope === "subjectId"
                ? "Same subject ID"
                : "Same request ID"}
            </span>
          )}
          {query.bin != null && (
            <Button
              type="button"
              variant="secondary"
              className="w-auto gap-1 px-2 py-1 text-xs"
              onClick={() => clear({ bin: undefined })}
            >
              {bin
                ? bin.start.slice(5, 16).replace("T", " ") + " UTC"
                : "Selected interval"}{" "}
              <X size={12} />
            </Button>
          )}
          {active.map((key) => {
            const selection = query[key]!;
            const values = diagnosticValues(selection);
            const excluded = !Array.isArray(selection);
            const description =
              values.length <= 2
                ? (excluded ? "Except " : "") +
                  (values.map((v) => name(key, v)).join(", ") || "None")
                : values.length + (excluded ? " excluded" : " selected");
            return (
              <Button
                key={key}
                type="button"
                variant="secondary"
                className="h-auto w-auto max-w-full gap-1 whitespace-normal break-all px-2 py-1 text-left text-xs"
                onClick={() => clear({ [key]: undefined, bin: undefined })}
              >
                {labels[key]} · {description}
                <X size={12} className="shrink-0" />
              </Button>
            );
          })}
        </div>
      )}
    </div>
  );
}
