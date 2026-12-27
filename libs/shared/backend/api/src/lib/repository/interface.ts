import type { SQL, Subquery } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import {
  IDumpResult,
  ISeedResult,
  type IConfiguration,
} from "../configuration";
import { type IFilter, type IFilterGroups } from "../query-builder/filters";
import { FindServiceProps } from "../services/interfaces";
import type { IAppAssembly } from "../app/bootstrap";

export interface IRestoreRecord {
  id: string;
  deletedAt: string;
}
export interface IDestroyRecord extends IRestoreRecord {
  confirm: true;
}
export interface IDestroyResult {
  id: string;
  destroyed: true;
}

export interface IResourceDescription {
  table: string;
  columns: string[];
  references: { column: string; table: string; targetColumn: string }[];
}

export interface ITransferable {
  dump: (props?: any) => Promise<IDumpResult>;
  seed: (props?: { seeds: ISeedResult[] }) => Promise<ISeedResult>;
}

// Shared between the owning service and its repository only.
export const maintenanceDelete = Symbol("maintenanceDelete");
export const lifecyclePolicy = Symbol("lifecyclePolicy");

export type ProjectionColumns<Row> = {
  [Field in keyof Row]-?: AnyPgColumn<{
    data: Exclude<Row[Field], null>;
    notNull: null extends Row[Field] ? false : true;
  }>;
};
export interface IReadProjection<Row> {
  records: Subquery<string, ProjectionColumns<Row>> & ProjectionColumns<Row>;
  track(filters?: IFilterGroups): Promise<void>;
}
export type ReadQueries = Pick<
  PostgresJsDatabase<any>,
  "select" | "selectDistinct" | "selectDistinctOn"
>;

interface IDefaultRepository extends ITransferable {
  readQueries?: ReadQueries;
  presenceProjection?(): IReadProjection<{ id: string }>;
  readProjection?(
    alias: string,
    scope?: (fields: Record<string, AnyPgColumn>) => SQL | undefined,
    includeArchived?: boolean,
  ): IReadProjection<Record<string, unknown>>;
  lockRecord?(
    id: string,
  ): Promise<{ id: string; variant?: unknown } | undefined>;
  hasStoredLink?(column: string, value: string): Promise<boolean>;
  [maintenanceDelete]?(id: string): Promise<void>;
  [lifecyclePolicy]?(
    action: "delete" | "restore" | "destroy",
    record: Record<string, unknown>,
  ): Promise<void>;
  appAssembly?: IAppAssembly;
  describe?: () => IResourceDescription;
  publicSlugIds?(slug: string, limit: number): Promise<string[]>;
  /**
   * The model configuration the repository was built from. Exposed so the REST
   * boundary can read `repository.outputSchema` (issue #270) without a second
   * DI binding in every module controller.
   */
  configuration?: ReturnType<IConfiguration["getConfiguration"]>;
  find: (props?: FindServiceProps) => Promise<any[]>;
  count: (props?: FindServiceProps) => Promise<number>;
  findByField: (field: string, value: any, deleted?: "only") => Promise<any>;
  findFirstByField: (
    field: string,
    value: any,
    deleted?: "only",
  ) => Promise<any>;
  insert: (data: any) => Promise<any>;
  delete: (props: { id: string }) => Promise<any>;
  restore: (props: IRestoreRecord) => Promise<any>;
  destroy: (props: IDestroyRecord) => Promise<IDestroyResult>;
  deleteFirstByField: (field: string, value: any) => Promise<any>;
  updateFirstByField: (field: string, value: any, data: any) => Promise<any>;
  consumeFirstByField: (
    field: string,
    value: any,
    data: any,
    predicate?: { and: IFilter[] },
  ) => Promise<any>;
}

export interface IRepository extends IDefaultRepository {}
