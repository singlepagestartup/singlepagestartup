import type { IFindByIdProps, IFindProps } from "@sps/shared-frontend-api";

export interface IContentRecord extends Record<string, unknown> {
  id: string;
  variant: string;
}

export interface IContentSdk {
  find: (
    props?: Pick<IFindProps, "options" | "params">,
  ) => Promise<unknown[] | undefined>;
  findById?: (
    props: Pick<IFindByIdProps, "id" | "options">,
  ) => Promise<unknown>;
}

export interface IContentFields {
  title?: 1 | 2 | 3 | 4 | 5 | 6;
  titleField?: string;
  titleFallbackField?: string;
  paragraphs?: readonly string[];
  status?: Readonly<Record<string, string>>;
  action?: true | { hrefField?: string; titleField?: string; localize?: false };
  link?: {
    path: string;
    segmentField?: string;
    titleField?: string;
    titleFallbackField?: string;
  };
}

export interface IContentChildRef {
  source: string;
  id: string;
  view?: string;
  linkPath?: string;
}

export interface IContentCollectionQuery {
  module: string;
  params?: IFindProps["params"];
  variants: readonly string[];
  limit: number;
}

export interface IContentReadContext {
  readonly pathname: string;
  readonly language: string;
  find(
    read: IContentSdk["find"],
    query: IContentCollectionQuery,
  ): Promise<IContentRecord[]>;
  routeRecord(source: string): IContentRecord | undefined;
}

export interface IContentModelVariant {
  fields?: IContentFields;
  card?: IContentFields;
  link?: IContentFields;
  views?: Readonly<Record<string, IContentFields>>;
  leaf?: true;
  routeChild?: string;
  routeChildView?: string;
  requiresChild?: string;
  visible?: (row: Readonly<IContentRecord>) => boolean;
  project?: (
    context: IContentReadContext,
    row: Readonly<IContentRecord>,
  ) =>
    | Promise<Readonly<Record<string, unknown>>>
    | Readonly<Record<string, unknown>>;
  children?: (
    context: IContentReadContext,
    row: IContentRecord,
  ) => Promise<readonly IContentChildRef[]>;
}

export interface IContentModel {
  api?: IContentSdk;
  requireExactRead?: boolean;
  routeSource?: string;
  /** Guest route records in ascending ID order, starting strictly after the cursor. */
  search?: (props: {
    after?: string;
    limit: number;
    signal: AbortSignal;
  }) => Promise<readonly IContentRecord[]>;
  variants: Readonly<Record<string, IContentModelVariant>>;
}

export interface IContentRelationVariant {
  parent: string;
  parentKey: string;
  parentVariants?: readonly string[];
  parentView?: IContentChildRef["view"] | "all";
  childKey: string;
  source: string | ((row: IContentRecord) => string | undefined);
  view?: IContentChildRef["view"];
  scope?: "chrome";
}

export interface IContentRelation {
  api: IContentSdk;
  variants: Readonly<
    Record<string, IContentRelationVariant | readonly IContentRelationVariant[]>
  >;
  nodes?: Readonly<Record<string, IContentModelVariant>>;
}

export interface IContentModule {
  models: Readonly<Record<string, IContentModel | undefined>>;
  relations: Readonly<Record<string, IContentRelation | undefined>>;
}
