import { z } from "zod";

export type IContentEntityKey = string;

export type IContentEntityKind = "model" | "relation";

export type IContentOperation =
  | "find"
  | "count"
  | "get"
  | "create"
  | "update"
  | "delete"
  | "restore"
  | "destroy";

export interface IContentFilter {
  column: string;
  method: string;
  value?: unknown;
}

export interface IContentOrderBy {
  column: string;
  method: "asc" | "desc";
}

export interface IContentQueryParams {
  deleted?: "only";
  filters?: {
    and?: IContentFilter[];
  };
  orderBy?: {
    and?: IContentOrderBy[];
  };
  limit?: number;
  offset?: number;
}

export interface IContentSdkOptions {
  headers?: Record<string, string>;
}

export interface IContentSdkAdapter<
  TEntity extends Record<string, unknown> = Record<string, unknown>,
> {
  find: (props?: {
    params?: IContentQueryParams;
    options?: IContentSdkOptions;
  }) => Promise<TEntity[] | undefined>;
  count: (props?: {
    params?: Pick<IContentQueryParams, "filters" | "deleted">;
    options?: IContentSdkOptions;
  }) => Promise<number | undefined>;
  findById: (props: {
    params?: Pick<IContentQueryParams, "deleted">;
    id: string;
    options?: IContentSdkOptions;
  }) => Promise<TEntity | undefined>;
  create: (props: {
    data: Record<string, unknown>;
    options?: IContentSdkOptions;
  }) => Promise<TEntity | undefined>;
  createFromUrl?: (props: {
    data: Record<string, unknown>;
    options?: IContentSdkOptions;
  }) => Promise<TEntity | undefined>;
  update: (props: {
    id: string;
    data: Record<string, unknown>;
    options?: IContentSdkOptions;
  }) => Promise<TEntity | undefined>;
  delete: (props: {
    id: string;
    options?: IContentSdkOptions;
  }) => Promise<TEntity | undefined>;
  restore: (props: {
    id: string;
    deletedAt: string;
    options?: IContentSdkOptions;
  }) => Promise<TEntity | undefined>;
  destroy: (props: {
    id: string;
    deletedAt: string;
    confirm: true;
    options?: IContentSdkOptions;
  }) => Promise<{ id: string; destroyed: true } | undefined>;
  findByUrl?: (props: {
    url: string;
    catchErrors?: boolean;
    silentErrorStatuses?: number[];
    options?: IContentSdkOptions;
  }) => Promise<TEntity | undefined>;
}

export interface IContentFieldDescriptor {
  name: string;
  type: string;
  required?: boolean;
  writable?: boolean;
  localized?: boolean;
  relation?: {
    module: string;
    model?: string;
    relation?: string;
    field: string;
  };
  description?: string;
}

export interface IContentEntityDescriptor<
  TEntity extends Record<string, unknown> = Record<string, unknown>,
> {
  key: IContentEntityKey;
  kind: IContentEntityKind;
  module: string;
  name: string;
  route: string;
  title: string;
  description: string;
  variants: readonly string[];
  fields: IContentFieldDescriptor[];
  localizedFields: string[];
  relationFields: IContentFieldDescriptor[];
  externalModules?: readonly string[];
  operations: readonly IContentOperation[];
  insertSchema: z.ZodObject;
  selectSchema: z.ZodObject;
  api: IContentSdkAdapter<TEntity>;
}

export interface IContentModelSummary {
  id: string;
  label: string;
  operations: readonly IContentOperation[];
}

export interface IContentRelationSummary {
  id: string;
  label: string;
  operations: readonly IContentOperation[];
}

export interface IContentModuleSummary {
  id: string;
  label: string;
  models: IContentModelSummary[];
  relations: IContentRelationSummary[];
}

export interface IContentEntitySummary {
  module: string;
  model?: string;
  relation?: string;
  label: string;
  route: string;
  description: string;
  variants: readonly string[];
  fields: IContentFieldDescriptor[];
  requiredFields: string[];
  writableFields: string[];
  localizedFields: string[];
  relationFields: IContentFieldDescriptor[];
  externalModules?: readonly string[];
  operations: readonly IContentOperation[];
  filterExamples: unknown[];
  writeExamples: {
    create?: unknown;
    update?: unknown;
    createFromUrl?: unknown;
    uploadBase64?: unknown;
  };
}

export type IContentToolEnvelope =
  | {
      ok: true;
      type: string;
      data: unknown;
      meta?: Record<string, unknown>;
    }
  | {
      ok: false;
      error: {
        kind: string;
        message: string;
        details?: unknown;
      };
    };

export interface IDeletePreview {
  module: string;
  model?: string;
  relation?: string;
  id: string;
  record: Record<string, unknown>;
  confirmationToken: string;
  relationContext?: Record<string, unknown>;
}

export interface IHostGraphCandidate {
  composition?: {
    ownerSelector: { module: string; model: string };
    ownerWidget: Record<string, unknown>;
    relationSelector: { module: string; relation: string };
    relation: Record<string, unknown>;
  }[];
  id: string;
  page: Record<string, unknown>;
  pageWidget: Record<string, unknown>;
  hostWidget?: Record<string, unknown>;
  externalWidgetRelation?: Record<string, unknown>;
  externalSelector?: {
    module: string;
    model: string;
  };
  externalWidget?: Record<string, unknown>;
  summary: {
    pageUrl?: string;
    pageId?: string;
    pageWidgetId?: string;
    hostWidgetId?: string;
    externalRelationId?: string;
    externalModule?: string;
    externalWidgetId?: string;
    adminTitle?: string;
    title?: string;
    slug?: string;
    variant?: string;
  };
}

export interface IHostGraphResult {
  url: string;
  language: string;
  page?: Record<string, unknown>;
  candidates: IHostGraphCandidate[];
  matchStatus: "none" | "single" | "multiple";
}
