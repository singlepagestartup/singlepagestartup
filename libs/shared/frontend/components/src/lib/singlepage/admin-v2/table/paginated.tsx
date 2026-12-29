"use client";

import { useContext, useEffect } from "react";
import { AdminRelationTabTitle } from "../form/relations";
import { Component as TableController } from "../table-controller/client";
import { useTableContext } from "../table-controller/Context";
import {
  DeletedRecords,
  type IAdminRecordsApi,
} from "../table-controller/Access";
import { Component as Skeleton } from "./Skeleton";
import type {
  IPaginatedTableProps,
  IReadOnlyTableSearchField,
  IReadOnlyTableQueryProps,
} from "./interface";

const defaultSearchableFields = [
  { column: "id", match: "uuid" },
] satisfies IReadOnlyTableSearchField[];
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function DeletedCount({
  api,
  filters,
}: {
  api: IAdminRecordsApi;
  filters: IReadOnlyTableQueryProps["params"]["filters"];
}) {
  const { setState } = useTableContext() ?? {};
  const { data, isError } = api.count({ params: { filters, deleted: "only" } });
  useEffect(() => {
    if (typeof data === "number")
      setState?.((previous) =>
        previous.total === data ? previous : { ...previous, total: data },
      );
  }, [data, setState]);
  return isError ? <p role="alert">Couldn’t load the count.</p> : null;
}

interface IRecordsProps<M extends { id: string }> extends Pick<
  IPaginatedTableProps<M>,
  "apiProps" | "useRecords" | "searchableFields" | "renderRows"
> {}

function Records<M extends { id: string }>({
  apiProps,
  useRecords,
  searchableFields,
  renderRows,
}: IRecordsProps<M>) {
  const {
    debouncedSearch = "",
    offset = 0,
    limit = 100,
    selectedField = "id",
    setState,
  } = useTableContext() ?? {};

  const deleted = useContext(DeletedRecords);
  const { deleted: _ignored, ...base } = apiProps?.params ?? {};
  const params: IReadOnlyTableQueryProps["params"] = {
    ...base,
    ...(deleted && { deleted: "only" }),
    offset,
    limit: limit + 1,
  };
  const field = searchableFields?.find(
    ({ column }) => column === selectedField,
  );
  const value = debouncedSearch.trim();

  if (field && value) {
    const exact =
      field.match === "exact" ||
      (field.match === "uuid" && uuidPattern.test(value));
    params.filters = {
      ...params.filters,
      and: [
        ...(params.filters?.and ?? []),
        { column: field.column, method: exact ? "eq" : "ilike", value },
      ],
    };
  }

  const query = useRecords({ params, options: apiProps?.options });
  const rows =
    query.status === "success"
      ? (query.data ?? []).filter(
          (row) =>
            Boolean("deletedAt" in row && row.deletedAt) === Boolean(deleted),
        )
      : [];
  const hasNextPage = rows.length > limit;
  const emptyPage = query.status === "success" && rows.length === 0;

  useEffect(() => {
    setState?.((prev) => {
      if (emptyPage && offset > 0 && prev.offset === offset) {
        return {
          ...prev,
          offset: Math.max(0, offset - limit),
          hasNextPage: false,
          selectedRowIds: [],
          visibleRowIds: [],
        };
      }

      return prev.hasNextPage === hasNextPage ? prev : { ...prev, hasNextPage };
    });
  }, [
    hasNextPage,
    emptyPage,
    offset,
    limit,
    debouncedSearch,
    selectedField,
    setState,
  ]);

  if (query.status === "pending") {
    return <Skeleton />;
  }
  if (query.status === "error") {
    return <p role="alert">Couldn’t load records.</p>;
  }

  return (
    <>
      {deleted && <DeletedCount api={deleted} filters={params.filters} />}
      {renderRows(rows.slice(0, limit))}
    </>
  );
}

export function PaginatedTable<M extends { id: string }>({
  searchableFields = defaultSearchableFields,
  ...props
}: IPaginatedTableProps<M>) {
  const tabTitle = useContext(AdminRelationTabTitle);
  return (
    <section
      className="grid min-w-0 grid-cols-1 gap-3"
      aria-label={props.title}
    >
      {props.title && props.title !== tabTitle && (
        <h2 className="text-lg font-semibold">{props.title}</h2>
      )}
      <TableController
        records={props.records ?? props.useRecords.adminRecords}
        module={props.module}
        name={props.name}
        type={props.type}
        language={props.language}
        isServer={false}
        variant="admin-v2-table"
        lookaheadPagination
        readOnly={props.readOnly && !props.adminForm}
        className={props.className}
        adminForm={props.adminForm}
        searchField={searchableFields[0]?.column}
        baseSearchableFields={searchableFields.map(({ column }) => column)}
      >
        <Records
          apiProps={props.apiProps}
          useRecords={props.useRecords}
          searchableFields={searchableFields}
          renderRows={props.renderRows}
        />
      </TableController>
    </section>
  );
}
