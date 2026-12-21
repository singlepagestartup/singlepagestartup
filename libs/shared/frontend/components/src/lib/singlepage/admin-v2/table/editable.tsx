"use client";

import { memo, useCallback, useMemo } from "react";
import {
  invalidateRouteQueries,
  queryClient,
} from "@sps/shared-frontend-client-api";
import { Component as Table } from "./Component";
import { Component as Row } from "../table-row/Component";
import { RowFields } from "../table-row/Fields";
import { TableRowSelection } from "./TableRowSelection";
import { PaginatedTable } from "./paginated";
import type {
  IReadOnlyTableProps,
  IReadOnlyTableViewProps,
  IReadOnlyTableRowProps,
  IRelationDelete,
} from "./interface";

interface IEditableTableViewProps<
  M extends { id: string },
> extends IReadOnlyTableViewProps<M> {
  adminForm: NonNullable<IReadOnlyTableProps<M>["adminForm"]>;
  useDelete: () => IRelationDelete;
  route: string;
}

interface IEditableTableRowProps<
  M extends { id: string },
> extends IReadOnlyTableRowProps<M> {
  adminForm: IEditableTableViewProps<M>["adminForm"];
  onDelete: (id: string) => Promise<unknown>;
}

function EditableRow<M extends { id: string }>({
  data,
  onDelete,
  columns,
  ...props
}: IEditableTableRowProps<M>) {
  const remove = useCallback(() => onDelete(data.id), [onDelete, data.id]);
  return (
    <Row variant="admin-v2-table-row" data={data} onDelete={remove} {...props}>
      <RowFields
        fields={columns.map(({ label, cell }) => ({
          label,
          value: cell(data),
        }))}
      />
    </Row>
  );
}
const RecordRow = memo(EditableRow) as typeof EditableRow;

export function EditableTableView<M extends { id: string }>({
  rows,
  useDelete,
  route,
  ...props
}: IEditableTableViewProps<M>) {
  const { mutateAsync } = useDelete();
  const remove = useCallback(
    async (id: string) => {
      const result = await mutateAsync({ id });
      await invalidateRouteQueries(queryClient, route);
      return result;
    },
    [mutateAsync, route],
  );
  const ids = useMemo(() => rows.map(({ id }) => id), [rows]);
  return (
    <Table
      variant="admin-v2-table"
      data={rows}
      language={props.language}
      isServer={false}
    >
      <TableRowSelection rowIds={ids} onDelete={remove} />
      {rows.map((data) => (
        <RecordRow
          key={data.id}
          data={data}
          onDelete={remove}
          module={props.module}
          name={props.name}
          type={props.type}
          language={props.language}
          isServer={false}
          columns={props.columns}
          adminForm={props.adminForm}
          detailsForm={props.detailsForm}
        />
      ))}
      {rows.length === 0 && (
        <p className="text-sm text-muted-foreground">
          {props.emptyMessage ?? "No records"}
        </p>
      )}
    </Table>
  );
}

interface IEditableTableProps<M extends { id: string }>
  extends
    IReadOnlyTableProps<M>,
    Pick<IEditableTableViewProps<M>, "useDelete" | "route"> {
  adminForm: IEditableTableViewProps<M>["adminForm"];
}

export function EditableTable<M extends { id: string }>({
  columns,
  detailsForm,
  useDelete,
  route,
  ...props
}: IEditableTableProps<M>) {
  return (
    <PaginatedTable
      {...props}
      readOnly={false}
      renderRows={(rows) => (
        <EditableTableView
          rows={rows}
          module={props.module}
          name={props.name}
          type={props.type}
          language={props.language}
          isServer={false}
          columns={columns}
          adminForm={props.adminForm}
          detailsForm={detailsForm}
          useDelete={useDelete}
          route={route}
        />
      )}
    />
  );
}
