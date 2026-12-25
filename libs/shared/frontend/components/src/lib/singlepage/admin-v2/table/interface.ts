import { ISpsComponentBase } from "@sps/ui-adapter";
import { IFindProps } from "@sps/shared-frontend-api";
import { ReactNode } from "react";
import type { IRelationScope } from "../form/relations";
import type { IAdminRecordsApi } from "../table-controller/Access";

/**
 * Contract for admin-v2 table components.
 *
 * @template M Table item type.
 * @template V Variant string type (usually `admin-v2-table`).
 */
export interface IComponentProps<
  M extends { id?: string } = { id?: string },
  V = string,
> extends ISpsComponentBase {
  /**
   * Table is client-only because it accepts function props
   * (`adminForm`, `leftModelAdminForm`, `rightModelAdminForm`).
   */
  isServer: false;
  /** Table render variant. */
  variant: V;
  /** API `find` params/options for list loading. */
  apiProps?: {
    /** Query params (filters, offset, limit). */
    params?: IFindProps["params"];
    /** Additional transport options. */
    options?: IFindProps["options"];
  };
  /** Extra class names for the table container. */
  className?: string;
  /** Create form callback used by the Add button in table-controller. */
  adminForm?: (props: ISpsComponentBase & { data?: M }) => ReactNode;
  /** Opens a read-only record in the standard row drawer. */
  detailsForm?: (props: ISpsComponentBase & { data?: M }) => ReactNode;
  /**
   * Legacy related form callback.
   * Kept for compatibility but not the primary wiring path in current admin-v2.
   */
  relatedAdminForm?: (props: ISpsComponentBase & { data?: M }) => ReactNode;
  /** Left-side model form callback for relation rows. */
  leftModelAdminForm?: (props: ISpsComponentBase & { data?: M }) => ReactNode;
  /** Right-side model form callback for relation rows. */
  rightModelAdminForm?: (props: ISpsComponentBase & { data?: M }) => ReactNode;
  /** Label for the left model action button in relation rows. */
  leftModelAdminFormLabel?: string;
  /** Label for the right model action button in relation rows. */
  rightModelAdminFormLabel?: string;
  /** Optional external page control (reserved). */
  page?: number;
  /** Optional external page size control (reserved). */
  limit?: number;
  /** Optional external debounced search value (reserved). */
  debouncedSearch?: string;
  /** Optional external offset control (reserved). */
  offset?: number;
  /** Context supplied by an enclosing admin relation tab. */
  relationTable?: IScopedRelationTable;
  /** Row renderer content. */
  children?: ReactNode;
}

/**
 * Extended table props with loaded items.
 *
 * @template M Table item type.
 * @template V Variant string type.
 * @template T Base table prop contract.
 */
export type IComponentPropsExtended<
  M extends { id?: string } = { id?: string },
  V = string,
  T extends IComponentProps<M, V> = IComponentProps<M, V>,
> = T & {
  /** Loaded table entities. */
  data: M[];
};

export interface IReadOnlyTableColumn<M> {
  label: string;
  cell: (row: M) => ReactNode;
}

export interface IReadOnlyTableQueryProps {
  params: NonNullable<IFindProps["params"]>;
  options?: IFindProps["options"];
  reactQueryOptions?: { enabled?: boolean };
}

export interface IReadOnlyTableSearchField {
  column: string;
  match: "uuid" | "text" | "exact";
}

export type IReadOnlyTableNavigation<M extends { id: string }> = Pick<
  IComponentProps<M>,
  | "detailsForm"
  | "leftModelAdminForm"
  | "leftModelAdminFormLabel"
  | "rightModelAdminForm"
  | "rightModelAdminFormLabel"
>;

interface IReadOnlyTableBaseProps<
  M extends { id: string },
> extends IReadOnlyTableNavigation<M> {
  module: string;
  name: string;
  type: "model" | "relation";
  language: string;
  isServer: false;
  columns: ReadonlyArray<IReadOnlyTableColumn<M>>;
}

export interface IReadOnlyTableRowProps<
  M extends { id: string },
> extends IReadOnlyTableBaseProps<M> {
  data: M;
}

export interface IReadOnlyTableViewProps<
  M extends { id: string },
> extends IReadOnlyTableBaseProps<M> {
  title?: string;
  emptyMessage?: string;
  rows: readonly M[];
}

export interface IReadOnlyTableProps<
  M extends { id: string },
> extends IReadOnlyTableBaseProps<M> {
  title?: string;
  emptyMessage?: string;
  /** Optional owning-domain creation form. Existing rows remain read-only. */
  adminForm?: (props: ISpsComponentBase & { data?: M }) => ReactNode;
  /** An SDK supplied separately when a reader enriches the records. */
  records?: IAdminRecordsApi;
  useRecords: ((props: IReadOnlyTableQueryProps) => {
    status: "pending" | "error" | "success";
    data?: M[];
  }) & { adminRecords?: IAdminRecordsApi };
  apiProps?: {
    params?: IFindProps["params"];
    options?: IFindProps["options"];
  };
  searchableFields?: readonly IReadOnlyTableSearchField[];
}

export interface IPaginatedTableProps<M extends { id: string }> extends Omit<
  IReadOnlyTableProps<M>,
  "columns" | "emptyMessage" | keyof IReadOnlyTableNavigation<M>
> {
  readOnly?: boolean;
  className?: string;
  renderRows: (rows: readonly M[]) => ReactNode;
}

export interface IAdminRelationRecord {
  id: string;
}

export interface IRelationEndpoint {
  label: string;
  render: () => ReactNode;
}

export interface IRelationEditorProps {
  scope: IRelationScope;
  data?: IAdminRelationRecord;
  initialValues?: Record<string, string>;
}

export interface IRelationEditOptions {
  canEdit: (row: IAdminRelationRecord) => boolean;
  form: (props: IRelationEditorProps) => ReactNode;
}

export interface IRelationDelete {
  mutateAsync: (props: { id: string }) => Promise<unknown>;
}

export interface IRelationTableNavigation {
  left?: IRelationEndpoint;
  right?: IRelationEndpoint;
}

export interface IScopedRelationTable {
  scope: IRelationScope;
  module: string;
  name: string;
  type: "model" | "relation";
  title: string;
  language: string;
  apiProps: NonNullable<IPaginatedTableProps<IAdminRelationRecord>["apiProps"]>;
  searchableFields: readonly IReadOnlyTableSearchField[];
  columns: readonly IReadOnlyTableColumn<IAdminRelationRecord>[];
  getEndpoints: (row: IAdminRelationRecord) => IRelationTableNavigation;
  initialValues?: Record<string, string>;
  edit?: IRelationEditOptions;
}

export type IRelationRecords =
  IReadOnlyTableProps<IAdminRelationRecord>["useRecords"];

export interface IScopedRelationTableProps extends IScopedRelationTable {
  useRecords: IRelationRecords;
  useDelete?: () => IRelationDelete;
}

export interface IAdminRelationEndpointProps {
  id: string;
  language: string;
  providerIdentity?: boolean;
  readOnly?: boolean;
}
