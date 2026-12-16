import type { IFindByIdProps, IFindProps } from "../actions";

export interface IContentRecord extends Record<string, unknown> {
  id: string;
  variant: string;
}

export interface IContentSdk {
  find: (
    props?: Pick<IFindProps, "options" | "params" | "onCollectionRead">,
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
  /**
   * Projects a link only, using `title` as the label and `url` as the
   * destination by default. See `recordBlocks` in `./record-blocks.ts`.
   */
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

export interface IContentRenderChild extends Omit<
  IContentChildRef,
  "linkPath"
> {
  relation?: string;
  relationVariant?: string;
  blocks: readonly IPageContentBlock[];
}

export interface IContentRenderContext {
  data: Readonly<IContentRecord>;
  language: string;
  view?: string;
  blocks: readonly IPageContentBlock[];
  children: readonly IContentRenderChild[];
  project(fields: IContentFields): readonly IPageContentBlock[];
  renderVariant?(
    name: string,
    children?: readonly IContentRenderChild[],
  ): readonly IPageContentBlock[];
}

export type IContentRenderer = (
  context: IContentRenderContext,
) => readonly IPageContentBlock[];

export interface IContentView extends IContentFields {
  render?: IContentRenderer;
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
  card?: IContentView;
  link?: IContentView;
  views?: Readonly<Record<string, IContentView>>;
  render?: IContentRenderer;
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
  renderers?: Readonly<Record<string, IContentRenderer>>;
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
  render?: IContentRenderer;
}

export interface IContentRelation {
  api?: IContentSdk;
  variants: Readonly<
    Record<string, IContentRelationVariant | readonly IContentRelationVariant[]>
  >;
  nodes?: Readonly<Record<string, IContentModelVariant>>;
  renderers?: Readonly<Record<string, IContentRenderer>>;
}

export interface IContentModule {
  models: Readonly<Record<string, IContentModel>>;
  relations: Readonly<Record<string, IContentRelation>>;
}

export interface IPageContentHeading {
  type: "heading";
  level: 1 | 2 | 3 | 4 | 5 | 6;
  text: string;
}

export interface IPageContentParagraph {
  type: "paragraph";
  text: string;
}

export interface IPageContentLink {
  type: "link";
  text: string;
  href: string;
}

export interface IPageContentImage {
  type: "image";
  src: string;
  alt: string;
}

export interface IPageContentList {
  type: "list";
  ordered: boolean;
  items: IPageContentBlock[][];
}

export type IPageContentBlock =
  | IPageContentHeading
  | IPageContentParagraph
  | IPageContentLink
  | IPageContentImage
  | IPageContentList;

export interface IPageContentResult {
  language: string;
  blocks: IPageContentBlock[];
  chrome?: IPageContentBlock[];
}
