"use client";

import { memo } from "react";
import { Component as Table } from "./Component";
import { Component as Row } from "../table-row/Component";
import { RowFields } from "../table-row/Fields";
import { PaginatedTable } from "./paginated";
import type {
  IReadOnlyTableProps,
  IReadOnlyTableRowProps,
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

export function ReadOnlyTable<M extends { id: string }>(
  props: IReadOnlyTableProps<M>,
) {
  return (
    <PaginatedTable
      {...props}
      readOnly
      renderRows={(rows) => (
        <ReadOnlyTableView
          module={props.module}
          name={props.name}
          type={props.type}
          language={props.language}
          isServer={false}
          columns={props.columns}
          rows={rows}
          emptyMessage={props.emptyMessage}
        />
      )}
    />
  );
}
