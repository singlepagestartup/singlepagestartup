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
  IReadOnlyTableNavigation,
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
  isServer,
  columns,
  data,
  ...navigation
}: IReadOnlyTableRowProps<M>) {
  return (
    <Row
      module={module}
      name={name}
      type={type}
      language={language}
      isServer={isServer}
      variant="admin-v2-table-row"
      readOnly
      data={data}
      {...navigation}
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
  isServer,
  columns,
  rows,
  title,
  emptyMessage = "No records",
  ...navigation
}: IReadOnlyTableViewProps<M>) {
  return (
    <div className="space-y-3">
      {title && <h2 className="text-lg font-semibold">{title}</h2>}
      <Table
        language={language}
        isServer={isServer}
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
            isServer={isServer}
            columns={columns}
            data={row}
            {...navigation}
          />
        ))}
        {rows.length === 0 && (
          <p className="text-sm text-muted-foreground">{emptyMessage}</p>
        )}
      </Table>
    </div>
  );
}

export function ReadOnlyTable<M extends { id: string }>({
  detailsForm,
  leftModelAdminForm,
  leftModelAdminFormLabel,
  rightModelAdminForm,
  rightModelAdminFormLabel,
  ...props
}: IReadOnlyTableProps<M>) {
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
          detailsForm={detailsForm}
          leftModelAdminForm={leftModelAdminForm}
          leftModelAdminFormLabel={leftModelAdminFormLabel}
          rightModelAdminForm={rightModelAdminForm}
          rightModelAdminFormLabel={rightModelAdminFormLabel}
        />
      )}
    />
  );
}
