"use client";

import { memo, useCallback, type ComponentType, type ReactNode } from "react";
import {
  invalidateRouteQueries,
  Provider as DefaultProvider,
  queryClient,
} from "@sps/shared-frontend-client-api";
import { ErrorBoundary } from "@sps/ui-adapter";
import { Component as Error } from "./Error";
import type { IRelationScope } from "../form/relations";
import { Component as Table } from "./Component";
import { PaginatedTable } from "./paginated";
import { TableRowSelection } from "./TableRowSelection";
import { Component as TableRow } from "../table-row/Component";
import { RowFields } from "../table-row/Fields";
import type {
  IAdminRelationEndpointProps,
  IAdminRelationRecord,
  IRelationDelete,
  IRelationEditOptions,
  IRelationEditorProps,
  IRelationRecords,
  IScopedRelationTable,
  IScopedRelationTableProps,
} from "./interface";

interface IRelationRowProps extends Pick<
  IScopedRelationTable,
  | "columns"
  | "scope"
  | "module"
  | "name"
  | "type"
  | "language"
  | "edit"
  | "getEndpoints"
> {
  data: IAdminRelationRecord;
  onDelete?: (id: string) => Promise<unknown>;
}

const RelationRow = memo(function RelationRow({
  data,
  scope,
  module,
  name,
  type,
  language,
  columns,
  edit,
  getEndpoints,
  onDelete,
}: IRelationRowProps) {
  const { left, right } = getEndpoints(data);
  const editable = edit?.canEdit(data) ?? false;
  const deleteRow = useCallback(() => onDelete?.(data.id), [data.id, onDelete]);

  return (
    <TableRow
      module={module}
      name={name}
      type={type}
      language={language}
      isServer={false}
      variant="admin-v2-table-row"
      data={data}
      readOnly={!editable}
      adminForm={
        editable && edit ? () => edit.form({ data, scope }) : undefined
      }
      leftModelAdminForm={left?.render}
      leftModelAdminFormLabel={left?.label}
      rightModelAdminForm={right?.render}
      rightModelAdminFormLabel={right?.label}
      onDelete={editable ? deleteRow : undefined}
    >
      <RowFields
        fields={columns.map(({ label, cell }) => ({
          label,
          value: cell(data),
        }))}
      />
    </TableRow>
  );
});

function RelationRecords({
  scope,
  initialValues,
  columns,
  getEndpoints,
  edit,
  useDelete: _useDelete,
  onDelete,
  ...props
}: IScopedRelationTableProps & {
  onDelete?: (id: string) => Promise<unknown>;
}) {
  return (
    <PaginatedTable
      {...props}
      isServer={false}
      readOnly={!edit}
      adminForm={edit ? () => edit.form({ scope, initialValues }) : undefined}
      renderRows={(rows) => (
        <Table
          language={props.language}
          isServer={false}
          variant="admin-v2-table"
          data={rows}
        >
          {edit && onDelete && (
            <TableRowSelection
              rowIds={rows.filter(edit.canEdit).map(({ id }) => id)}
              onDelete={onDelete}
            />
          )}
          {rows.map((data) => (
            <RelationRow
              key={data.id}
              data={data}
              scope={scope}
              module={props.module}
              name={props.name}
              type={props.type}
              language={props.language}
              columns={columns}
              getEndpoints={getEndpoints}
              edit={edit}
              onDelete={onDelete}
            />
          ))}
          {!rows.length && (
            <p className="text-sm text-muted-foreground">No records</p>
          )}
        </Table>
      )}
    />
  );
}

function EditableRelationRecords({
  useDelete,
  ...props
}: IScopedRelationTableProps & { useDelete: () => IRelationDelete }) {
  const { mutateAsync } = useDelete();
  const onDelete = useCallback(
    (id: string) => mutateAsync({ id }),
    [mutateAsync],
  );
  return <RelationRecords {...props} onDelete={onDelete} />;
}

export function ScopedRelationTable(props: IScopedRelationTableProps) {
  if (props.edit && props.useDelete) {
    return <EditableRelationRecords {...props} useDelete={props.useDelete} />;
  }
  return <RelationRecords {...props} edit={undefined} />;
}

export interface IAdminRelationOptions {
  editable?: false;
  canEdit?: (row: IAdminRelationRecord) => boolean;
  renderForm?: IRelationEditOptions["form"];
  replaceConfigured?: boolean;
  getFieldEndpointProps?: (
    column: string,
    row: IAdminRelationRecord,
  ) =>
    | Pick<IAdminRelationEndpointProps, "providerIdentity" | "readOnly">
    | undefined;
  getEndpointOptions?: (
    scope: IRelationScope,
    row: IAdminRelationRecord,
  ) => {
    rightColumn?: string;
    rightProps?: Pick<
      IAdminRelationEndpointProps,
      "providerIdentity" | "readOnly"
    >;
  };
}

export interface IAdminRelationBinding extends IAdminRelationOptions {
  Table: ComponentType<IScopedRelationTable>;
}

export function relationForm<P extends object>(
  Component: (props: P) => ReactNode,
): IRelationEditOptions["form"] {
  return ({ scope, data, initialValues }: IRelationEditorProps) => {
    const props = {
      variant: "admin-v2-form",
      isServer: false,
      language: scope.language,
      data: data ?? initialValues,
    };
    return <Component {...(props as unknown as P)} />;
  };
}

export function relationTable<P extends object>(
  Component: (props: P) => ReactNode,
  options: IAdminRelationOptions = {},
): IAdminRelationBinding {
  return {
    ...options,
    Table: function RelationTable(props) {
      const componentProps = {
        variant: "admin-v2-table",
        isServer: false,
        language: props.language,
        apiProps: props.apiProps,
        relationTable: props,
      };
      return <Component {...(componentProps as unknown as P)} />;
    },
  };
}

export function readOnlyRelationTable(
  useRecords: IRelationRecords,
  options: IAdminRelationOptions = {},
  Provider: ComponentType<{ children: ReactNode }> = DefaultProvider,
): IAdminRelationBinding {
  return {
    ...options,
    Table: function ReadOnlyRelationTable(props) {
      return (
        <ErrorBoundary fallback={<Error />}>
          <Provider>
            <ScopedRelationTable {...props} useRecords={useRecords} />
          </Provider>
        </ErrorBoundary>
      );
    },
  };
}

export function editableRelationTable(
  useRecords: IRelationRecords,
  deleteRecord: (props?: {
    reactQueryOptions?: { onSuccess?: () => Promise<void> };
  }) => IRelationDelete,
  route: string,
  Provider: ComponentType<{ children: ReactNode }> = DefaultProvider,
): IAdminRelationBinding {
  function useDelete() {
    return deleteRecord({
      reactQueryOptions: {
        onSuccess: () => invalidateRouteQueries(queryClient, route),
      },
    });
  }

  return {
    Table: function EditableRelationTable(props) {
      return (
        <ErrorBoundary fallback={<Error />}>
          <Provider>
            <ScopedRelationTable
              {...props}
              useRecords={useRecords}
              useDelete={useDelete}
            />
          </Provider>
        </ErrorBoundary>
      );
    },
  };
}

export function modelForm<P extends object>(
  Component: (props: P) => ReactNode,
  options?: { readOnly: true },
) {
  function ModelForm({ id, language }: IAdminRelationEndpointProps) {
    const props = {
      variant: "admin-v2-form",
      isServer: false,
      language,
      data: { id },
    };
    return <Component {...(props as unknown as P)} />;
  }
  return Object.assign(ModelForm, { readOnly: options?.readOnly });
}
