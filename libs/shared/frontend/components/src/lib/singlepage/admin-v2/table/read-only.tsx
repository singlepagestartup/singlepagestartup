"use client";

import { memo, useEffect } from "react";
import { Component as Table } from "./Component";
import { Component as Row } from "../table-row/Component";
import { RowFields } from "../table-row/Fields";
import { Component as TableController } from "../table-controller/client";
import { useTableContext } from "../table-controller/Context";
import { Component as Skeleton } from "./Skeleton";
import type {
  IReadOnlyTableProps,
  IReadOnlyTableQueryProps,
  IReadOnlyTableRowProps,
  IReadOnlyTableSearchField,
  IReadOnlyTableViewProps,
} from "./interface";

export type {
  IReadOnlyTableColumn,
  IReadOnlyTableProps,
  IReadOnlyTableQueryProps,
  IReadOnlyTableRowProps,
  IReadOnlyTableSearchField,
  IReadOnlyTableViewProps,
} from "./interface";

const defaultSearchableFields = [
  { column: "id", match: "uuid" },
] satisfies IReadOnlyTableSearchField[];
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function RecordRow<M extends { id: string }>({
  module,
  name,
  type,
  language,
  columns,
  data,
}: IReadOnlyTableRowProps<M>) {
  return (
    <Row
      module={module}
      name={name}
      type={type}
      language={language}
      isServer={false}
      variant="admin-v2-table-row"
      readOnly
      data={data}
    >
      <RowFields
        fields={columns.map(({ label, cell }) => ({
          label,
          value: cell(data),
        }))}
      />
    </Row>
  );
}

export const ReadOnlyTableRow = memo(RecordRow) as typeof RecordRow;

export function ReadOnlyTableView<M extends { id: string }>({
  module,
  name,
  type,
  language,
  columns,
  rows,
  title,
  emptyMessage = "No records",
}: IReadOnlyTableViewProps<M>) {
  return (
    <div className="space-y-3">
      {title && <h2 className="text-lg font-semibold">{title}</h2>}
      <Table
        language={language}
        isServer={false}
        variant="admin-v2-table"
        data={rows}
      >
        {rows.map((row) => (
          <ReadOnlyTableRow
            key={row.id}
            module={module}
            name={name}
            type={type}
            language={language}
            isServer={false}
            columns={columns}
            data={row}
          />
        ))}
        {rows.length === 0 && (
          <p className="text-sm text-muted-foreground">{emptyMessage}</p>
        )}
      </Table>
    </div>
  );
}

function Records<M extends { id: string }>({
  module,
  name,
  type,
  language,
  columns,
  apiProps,
  useRecords,
  searchableFields,
  emptyMessage,
}: IReadOnlyTableProps<M>) {
  const {
    debouncedSearch = "",
    offset = 0,
    limit = 100,
    selectedField = "id",
    setState,
  } = useTableContext() ?? {};

  const params: IReadOnlyTableQueryProps["params"] = {
    ...apiProps?.params,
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
  const rows = query.status === "success" ? (query.data ?? []) : [];
  const hasNextPage = rows.length > limit;

  useEffect(() => {
    setState?.((prev) =>
      prev.hasNextPage === hasNextPage ? prev : { ...prev, hasNextPage },
    );
  }, [hasNextPage, offset, limit, debouncedSearch, selectedField, setState]);

  if (query.status === "pending") {
    return <Skeleton />;
  }
  if (query.status === "error") {
    return <p role="alert">Couldn’t load records.</p>;
  }

  return (
    <ReadOnlyTableView
      module={module}
      name={name}
      type={type}
      language={language}
      isServer={false}
      columns={columns}
      rows={rows.slice(0, limit)}
      emptyMessage={emptyMessage}
    />
  );
}

export function ReadOnlyTable<M extends { id: string }>({
  searchableFields = defaultSearchableFields,
  ...props
}: IReadOnlyTableProps<M>) {
  return (
    <section className="grid min-w-0 gap-3" aria-label={props.title}>
      {props.title && <h2 className="text-lg font-semibold">{props.title}</h2>}
      <TableController
        module={props.module}
        name={props.name}
        type={props.type}
        language={props.language}
        isServer={false}
        variant="admin-v2-table"
        readOnly
        searchField={searchableFields[0]?.column}
        baseSearchableFields={searchableFields.map(({ column }) => column)}
      >
        <Records
          module={props.module}
          name={props.name}
          type={props.type}
          language={props.language}
          isServer={false}
          columns={props.columns}
          apiProps={props.apiProps}
          useRecords={props.useRecords}
          searchableFields={searchableFields}
          emptyMessage={props.emptyMessage}
        />
      </TableController>
    </section>
  );
}
