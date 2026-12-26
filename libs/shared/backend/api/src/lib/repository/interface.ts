import {
  IDumpResult,
  ISeedResult,
  type IConfiguration,
} from "../configuration";
import { type IFilter } from "../query-builder/filters";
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

interface IDefaultRepository extends ITransferable {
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
