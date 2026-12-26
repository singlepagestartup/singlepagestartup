"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Input,
  Checkbox,
  Button,
  Select,
  SelectTrigger,
  SelectContent,
  SelectItem,
  SelectValue,
  SheetTrigger,
  SheetContent,
  SheetTitle,
  SheetDescription,
} from "@sps/shared-ui-shadcn";
import { Plus, Search } from "lucide-react";
import { cn } from "@sps/shared-frontend-client-utils";
import { TableContext, type TableContextType } from "./Context";
import { type IComponentProps } from "./interface";
import { TablePagination } from "./Pagination";
import { AdminRecordAccess, DeletedRecords, Permission } from "./Access";
import {
  DiscardChanges,
  FormChanges,
  FormDialog,
  useFormChanges,
} from "../../admin/form/FormDialog";

const DEFAULT_SEARCHABLE_FIELDS = [
  "id",
  "adminTitle",
  "title",
  "variant",
  "slug",
];
const DEFAULT_PAGE_SIZES = ["2", "5", "10", "25", "50", "100"];

function getFieldLabel(field: string) {
  return field
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export function Component<M extends { id?: string }>(
  props: IComponentProps<M>,
) {
  const nested = React.useContext(TableContext) !== null;
  const parameter = nested
    ? ["deleted", props.module, props.name].join(".")
    : "deleted";
  const route = props.records?.route;
  if (!route)
    return <Controller {...props} parameter={parameter} allowed={false} />;
  return (
    <Permission route={route + "/trash"} method="GET">
      {(list) => (
        <Permission route={route + "/trash/count"} method="GET">
          {(count) => (
            <Controller
              {...props}
              parameter={parameter}
              allowed={list && count}
            />
          )}
        </Permission>
      )}
    </Permission>
  );
}

function Controller<M extends { id?: string }>(
  props: IComponentProps<M> & {
    parameter: string;
    allowed: boolean | undefined;
  },
) {
  const { checks, checkChanges } = useFormChanges();
  const [confirmLanguage, setConfirmLanguage] = useState<string>();
  const access = React.useContext(AdminRecordAccess);
  const lookaheadPagination = props.lookaheadPagination ?? props.readOnly;
  const baseSearchableFields =
    props.baseSearchableFields ?? DEFAULT_SEARCHABLE_FIELDS;
  const baseCount = props.baseCount ?? DEFAULT_PAGE_SIZES;
  const [state, setState] = useState<TableContextType>({
    search: "",
    debouncedSearch: "",
    offset: 0,
    limit: 100,
    selectedField: lookaheadPagination ? (props.searchField ?? "id") : "id",
    searchField: props.searchField ?? "id",
    total: 0,
    selectedRowIds: [],
    visibleRowIds: [],
    bulkDeletePending: false,
  });

  const setDeleted = useCallback((deleted: boolean) => {
    setConfirmLanguage(undefined);
    setState((previous) =>
      Boolean(previous.deleted) === deleted
        ? previous
        : {
            ...previous,
            deleted,
            deletionNotice: undefined,
            offset: 0,
            total: 0,
            hasNextPage: false,
            selectedRowIds: [],
            visibleRowIds: [],
            bulkDeletePending: false,
          },
    );
  }, []);
  const requestDeleted = useCallback(
    (deleted: boolean) => {
      // Only entering the deleted collection replaces editable forms.
      // Losing permission must always clear the read-only collection.
      const changed = deleted && !state.deleted && checkChanges();
      if (changed) setConfirmLanguage(changed);
      else setDeleted(deleted);
    },
    [checkChanges, setDeleted, state.deleted],
  );
  useEffect(() => {
    const sync = () =>
      requestDeleted(
        props.allowed === true &&
          new URLSearchParams(window.location.search).get(props.parameter) ===
            "only",
      );
    sync();
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, [props.allowed, props.parameter, requestDeleted]);

  const writeMode = (deleted: boolean, resetPage: boolean) => {
    const url = new URL(window.location.href);
    if (deleted) url.searchParams.set(props.parameter, "only");
    else url.searchParams.delete(props.parameter);
    if (resetPage && props.parameter === "deleted")
      url.searchParams.delete("page");
    window.history.replaceState(window.history.state, "", url);
  };
  const toggleDeleted = (value: boolean | "indeterminate") => {
    const deleted = value === true;
    writeMode(deleted, true);
    requestDeleted(deleted);
  };

  const { limit } = state;
  const [selectedCount, setSelectedCount] = useState(String(limit));

  useEffect(() => {
    const t = setTimeout(() => {
      setState((prev) => ({ ...prev, debouncedSearch: prev.search }));
    }, 300);
    return () => clearTimeout(t);
  }, [state.search]);

  useEffect(() => {
    const next = Number(selectedCount);
    if (!Number.isFinite(next) || next <= 0) return;
    setState((prev) => {
      if (prev.limit === next) {
        return prev;
      }

      return {
        ...prev,
        limit: next,
        offset: 0,
        hasNextPage: false,
        selectedRowIds: [],
        visibleRowIds: [],
      };
    });
  }, [selectedCount]);

  useEffect(() => {
    setSelectedCount(String(state.limit));
  }, [state.limit]);

  useEffect(() => {
    setState((prev) => ({
      ...prev,
      searchField: props.searchField ?? prev.searchField ?? "id",
      selectedRowIds: [],
      visibleRowIds: [],
    }));
  }, [props.searchField]);

  const availableFields = useMemo(() => {
    const all = [...baseSearchableFields, ...(props.searchableFields ?? [])];
    return Array.from(new Set(all));
  }, [baseSearchableFields, props.searchableFields]);

  useEffect(() => {
    if (lookaheadPagination) return;

    const totalPages = Math.max(1, Math.ceil(state.total / state.limit));
    const maxOffset = Math.max(0, (totalPages - 1) * state.limit);

    if (state.offset > maxOffset) {
      setState((prev) => ({
        ...prev,
        offset: maxOffset,
        selectedRowIds: [],
        visibleRowIds: [],
      }));
    }
  }, [lookaheadPagination, state.total, state.limit, state.offset]);

  const rawCurrentPage = Math.floor(state.offset / state.limit) + 1;
  const totalPages = Math.max(1, Math.ceil(state.total / state.limit));
  const currentPage = lookaheadPagination
    ? rawCurrentPage
    : Math.min(rawCurrentPage, totalPages);
  const canGoPrevious = state.offset > 0;
  const canGoNext = lookaheadPagination
    ? state.hasNextPage === true
    : currentPage < totalPages;
  const goPrevious = useCallback(() => {
    setState((prev) => ({
      ...prev,
      offset: Math.max(0, prev.offset - prev.limit),
      hasNextPage: false,
      selectedRowIds: [],
      visibleRowIds: [],
    }));
  }, []);
  const goNext = useCallback(() => {
    setState((prev) => ({
      ...prev,
      offset: prev.offset + prev.limit,
      hasNextPage: false,
      selectedRowIds: [],
      visibleRowIds: [],
    }));
  }, []);

  // Revoked access must stop rendering the previous page in the same commit.
  const contextValue = useMemo(
    () =>
      state.deleted && !props.allowed
        ? { ...state, deleted: false, total: 0, offset: 0 }
        : state,
    [state, props.allowed],
  );

  const table = (
    <DeletedRecords.Provider
      value={props.allowed && state.deleted ? (props.records ?? null) : null}
    >
      <TableContext.Provider value={[contextValue, setState]}>
        <div
          data-module={props.module}
          data-variant={props.variant}
          {...(props.type === "relation"
            ? {
                "data-relation": props.name,
              }
            : {
                "data-model": props.name,
              })}
          className={cn("@container w-full min-w-0 space-y-3", props.className)}
        >
          <section className="rounded-lg border border-border bg-card p-4">
            <div
              className={cn(
                "flex flex-wrap items-center gap-3 @lg:flex-nowrap",
                props.readOnly && "@lg:flex-wrap",
              )}
            >
              <div className="relative min-w-0 flex-1 basis-full @lg:basis-0">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Search entities..."
                  value={state.search}
                  onChange={(e) => {
                    const value = e.target.value;
                    setState((prev) => ({
                      ...prev,
                      search: value,
                      offset: 0,
                      hasNextPage: false,
                      selectedRowIds: [],
                      visibleRowIds: [],
                    }));
                  }}
                  className="w-full py-2 pl-9 pr-3 text-sm"
                />
              </div>

              <Select
                value={state.selectedField}
                onValueChange={(v) => {
                  setState((prev) => ({
                    ...prev,
                    selectedField: v,
                    offset: 0,
                    hasNextPage: false,
                    selectedRowIds: [],
                    visibleRowIds: [],
                  }));
                }}
              >
                <SelectTrigger className="min-w-0 flex-1 basis-32 @lg:w-[180px] @lg:flex-none">
                  <SelectValue placeholder="Field" />
                </SelectTrigger>
                <SelectContent>
                  {availableFields.map((field) => (
                    <SelectItem key={field} value={field}>
                      {`Field: ${getFieldLabel(field)}`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {props.allowed && (
                <label className="inline-flex cursor-pointer items-center gap-2 whitespace-nowrap text-sm font-medium">
                  <Checkbox
                    checked={!!state.deleted}
                    disabled={state.bulkDeletePending}
                    onCheckedChange={toggleDeleted}
                  />
                  {props.language === "ru" ? "Удалённые" : "Deleted"}
                </label>
              )}
              {!state.deleted && !props.readOnly && props.adminForm ? (
                <FormDialog sheet>
                  <SheetTrigger asChild>
                    <Button
                      type="button"
                      className="inline-flex w-fit shrink-0 items-center rounded-md border border-slate-400 bg-slate-900 px-3 py-2 text-sm font-semibold text-white shadow-sm transition hover:border-slate-500 hover:bg-slate-800 hover:text-white"
                    >
                      <Plus className="mr-2 h-4 w-4" />
                      Add new
                    </Button>
                  </SheetTrigger>
                  <SheetContent
                    side="right"
                    className="h-screen w-full max-w-3xl overflow-y-auto p-0 sm:max-w-3xl"
                  >
                    <SheetTitle className="sr-only">{props.name}</SheetTitle>
                    <SheetDescription className="sr-only">
                      {props.name}
                    </SheetDescription>
                    {props.adminForm({
                      language: props.language,
                      isServer: false,
                    })}
                  </SheetContent>
                </FormDialog>
              ) : null}
            </div>
            {contextValue.deleted && (
              <p className="mt-3 text-sm text-muted-foreground" role="status">
                {contextValue.deletionNotice ??
                  (props.language === "ru"
                    ? "Чтобы отредактировать запись, сначала восстановите её."
                    : "Restore a record before editing it.")}
              </p>
            )}
          </section>

          <section
            className="space-y-3"
            key={contextValue.deleted ? "deleted" : "active"}
          >
            {contextValue.deleted && access?.Scope ? (
              <access.Scope
                scopeKey={JSON.stringify([
                  access.subjectId,
                  props.records?.route,
                  "deleted",
                ])}
              >
                {props.children}
              </access.Scope>
            ) : (
              props.children
            )}
          </section>

          <TablePagination
            canGoPrevious={canGoPrevious}
            canGoNext={canGoNext}
            onPrevious={goPrevious}
            onNext={goNext}
          >
            <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
              <Select value={selectedCount} onValueChange={setSelectedCount}>
                <SelectTrigger className="w-[140px] max-w-full">
                  <SelectValue placeholder="Per page" />
                </SelectTrigger>
                <SelectContent>
                  {baseCount.map((c) => (
                    <SelectItem key={`c-${c}`} value={c}>
                      {c} per page
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <span className="text-sm text-muted-foreground">
                {lookaheadPagination && !contextValue.deleted
                  ? `Page ${currentPage}`
                  : `Page ${currentPage} of ${totalPages} (${state.total} total)`}
              </span>
            </div>
          </TablePagination>
        </div>
      </TableContext.Provider>
    </DeletedRecords.Provider>
  );
  return (
    <FormChanges.Provider value={checks}>
      {table}
      {confirmLanguage && props.allowed && (
        <DiscardChanges
          language={confirmLanguage}
          onKeep={() => {
            writeMode(false, false);
            setConfirmLanguage(undefined);
          }}
          onDiscard={() => setDeleted(true)}
        />
      )}
    </FormChanges.Provider>
  );
}
