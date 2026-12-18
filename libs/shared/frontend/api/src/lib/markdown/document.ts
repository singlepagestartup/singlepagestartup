import type { IRouteParams } from "@sps/shared-utils";
import type {
  IContentChildRef,
  IContentCollectionQuery,
  IContentFields,
  IContentModel,
  IContentReadContext,
  IContentRecord,
  IContentRelationVariant,
  IContentRenderChild,
  IContentSdk,
  IPageContentBlock,
} from "./interface";
import type { IContentEdge, IContentPolicy, IContentSource } from "./graph";
import { MarkdownOutput } from "./output";
import { recordBlocks, rendererData } from "./record-blocks";
import { renderMarkdownDefault, renderMarkdownHidden } from "./renderers";
import {
  contentFields,
  contentVariant,
  isPublicContentRecord,
} from "./variants";

const publicOptions = {
  cache: "no-store",
  credentials: "omit",
  redirect: "error",
  headers: { "X-SPS-Consistency": "1" },
} as const;

type GuestRead = <T>(
  reader: object,
  params: unknown,
  load: () => Promise<T>,
  complete: (result: T) => boolean,
) => Promise<T>;

type PublicRouteIds = (
  name: string,
  slug: string,
  limit: number,
) => Promise<string[]>;

export const defaultContentLimits = {
  nodes: 512,
  depth: 12,
  reads: 160,
  operationReads: 128,
  exactReads: 64,
  rows: 1600,
  textNodes: 16000,
  characters: 400000,
};

const queryBatchSize = 48;
const queryPageSize = 100;
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

interface IPlacementRef extends IContentChildRef {
  scope?: "chrome";
  placement?: {
    relation: string;
    row: IContentRecord;
    render?: IContentRelationVariant["render"];
  };
}

interface INode extends IPlacementRef {
  row: IContentRecord;
  children: INode[];
  ancestors: ReadonlySet<string>;
  blocked?: true;
}

interface IRouteBinding {
  ref: IContentChildRef;
  row: IContentRecord;
}

interface IRequestedRows {
  rows: unknown[];
  count: number;
}

function inaccessible(error: unknown): boolean {
  return (
    !!error &&
    typeof error === "object" &&
    "status" in error &&
    [401, 403, 404].includes(Number(error.status))
  );
}

function protectedCollection(error: unknown): boolean {
  return (
    inaccessible(error) && Number((error as { status: number }).status) !== 404
  );
}

function record(value: unknown): IContentRecord | undefined {
  if (
    value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    "id" in value &&
    typeof value.id === "string" &&
    "variant" in value &&
    typeof value.variant === "string"
  ) {
    return value as IContentRecord;
  }
  return undefined;
}

function relationOrder(a: IContentRecord, b: IContentRecord) {
  return (
    Number(a.orderIndex) - Number(b.orderIndex) || a.id.localeCompare(b.id)
  );
}

/** Cache rows per request and batch each traversal level before rendering it. */
export class ContentDocument implements IContentReadContext {
  private reads = 0;
  private operationReads = 0;
  private incomplete = false;

  get partial() {
    return this.incomplete;
  }
  private exactReads = 0;
  private fetchedRows = 0;
  private visitedNodes = 1;
  private textNodes = 0;
  private characters = 0;
  private readonly routeRecords = new Map<string, IRouteBinding>();
  private readonly collectionReads = new WeakMap<
    object,
    Map<string, Promise<IRequestedRows>>
  >();
  private readonly nodes = new Map<
    string,
    Map<string, IContentRecord | undefined>
  >();
  private readonly edges = new Map<
    IContentEdge,
    Map<string, IContentRecord[]>
  >();

  constructor(
    private readonly policy: IContentPolicy,
    private readonly limits: typeof defaultContentLimits,
    readonly pathname: string,
    readonly language: string,
    private readonly guestRead: GuestRead = (_reader, _params, load) => load(),
    private readonly publicRouteIds?: PublicRouteIds,
  ) {}

  async resolveParams(
    params: IRouteParams,
    resolvedIds?: ReadonlyMap<string, string | undefined>,
  ): Promise<boolean> {
    this.routeRecords.clear();
    const entries = Object.entries(params);
    if (entries.length > this.limits.exactReads) {
      return false;
    }
    for (const [key, value] of entries) {
      const binding = await this.resolveBinding(key, value, resolvedIds);
      if (!binding) {
        this.routeRecords.clear();
        return false;
      }
      this.routeRecords.set(key, binding);
    }
    return true;
  }

  private async resolveBinding(
    key: string,
    encoded: string | undefined,
    resolvedIds?: ReadonlyMap<string, string | undefined>,
  ) {
    const separator = key.lastIndexOf(".");
    const name = key.slice(0, separator);
    const source = this.policy.routeSources.get(name);
    const column = key.slice(separator + 1);
    const definition = source && this.policy.sources.get(source);
    if (
      !source ||
      !definition ||
      !definition.api?.findById ||
      !encoded ||
      !["id", "slug"].includes(column)
    ) {
      return;
    }
    let value: string;
    try {
      value = decodeURIComponent(encoded);
    } catch {
      return;
    }
    if (
      !value ||
      value.length > 255 ||
      (column === "id" && !uuid.test(value))
    ) {
      return;
    }

    let id: string | undefined = value;
    if (column === "slug") {
      if (resolvedIds?.has(key)) {
        id = resolvedIds.get(key);
      } else {
        try {
          const rows = await this.findByValues(
            definition.api,
            column,
            [value],
            Object.keys(definition.variants),
            false,
            2,
            false,
            Boolean(this.publicRouteIds),
          );
          if (rows.length !== 1 || rows[0].slug !== value) {
            return;
          }
          id = rows[0].id;
        } catch (error) {
          if (!this.publicRouteIds || !protectedCollection(error)) {
            throw error;
          }
          const row = await this.resolveProtectedSlug(
            name,
            value,
            definition,
            this.publicRouteIds,
          );
          if (row) {
            return { ref: { source, id: row.id }, row };
          }
          return undefined;
        }
      }
    }
    if (!id) {
      return;
    }
    const row = await this.readExact(definition, id);
    if (!row || row[column] !== value) {
      return;
    }
    return { ref: { source, id: row.id }, row };
  }

  private async resolveProtectedSlug(
    name: string,
    slug: string,
    definition: IContentSource,
    publicRouteIds: PublicRouteIds,
  ): Promise<IContentRecord | undefined> {
    // Discovery itself is one read. Exact candidate reads share the same
    // limits as all other anonymous SDK requests in this document.
    this.useRead();
    const limit = Math.min(
      this.limits.reads - this.reads,
      this.limits.exactReads - this.exactReads,
    );
    const ids = await publicRouteIds(name, slug, limit);
    if (ids.length > limit) {
      throw new Error("Public page content exceeds the route candidate limit");
    }

    let match: IContentRecord | undefined;
    const batchSize = 4;
    for (let offset = 0; offset < ids.length; offset += batchSize) {
      const batch = await Promise.all(
        ids
          .slice(offset, offset + batchSize)
          .map((id) => this.readGuestRecord(definition, id)),
      );
      for (const row of batch) {
        if (row?.slug !== slug) {
          continue;
        }
        if (match) {
          return undefined;
        }
        match = row;
      }
    }
    if (match && contentVariant(match, definition.variants)) {
      return match;
    }
    return undefined;
  }

  private routeBinding(source: string) {
    const named = this.routeRecords.get(source);
    if (named) {
      return named;
    }
    const matches = [...this.routeRecords.values()].filter(
      ({ ref }) => ref.source === source,
    );
    if (matches.length === 1) {
      return matches[0];
    }
    if (
      matches.length &&
      matches.every(({ ref }) => ref.id === matches[0].ref.id)
    ) {
      return matches[0];
    }
    return undefined;
  }

  routeRecord(source: string) {
    return this.routeBinding(source)?.row;
  }

  publicRecordIds(source: string): readonly string[] {
    const definition = this.policy.sources.get(source);
    if (!definition) return [];
    return [...(this.nodes.get(source)?.values() ?? [])]
      .filter((row): row is IContentRecord =>
        Boolean(row && contentVariant(row, definition.variants)),
      )
      .map(({ id }) => id)
      .sort();
  }

  private useRead() {
    this.reads += 1;
    if (this.reads > this.limits.reads) {
      throw new Error("Public page content exceeds the read limit");
    }
  }

  private useText(characters = 0) {
    this.textNodes += 1;
    this.characters += characters;
    if (
      this.textNodes > this.limits.textNodes ||
      this.characters > this.limits.characters
    ) {
      throw new Error("Public page content exceeds the text limit");
    }
  }

  private async readGuestRecord(definition: IContentSource, id: string) {
    if (!definition.api?.findById || !uuid.test(id)) {
      return undefined;
    }
    this.exactReads += 1;
    if (this.exactReads > this.limits.exactReads) {
      throw new Error("Public page content exceeds the exact read limit");
    }
    this.useRead();
    try {
      const api = definition.api;
      const read = definition.api.findById;
      const response = await this.guestRead(
        api,
        id,
        () => read.call(api, { id, options: publicOptions }),
        (value) => record(value)?.id === id,
      );
      const row = record(response);
      if (row?.id === id) {
        return row;
      }
    } catch (error) {
      if (!inaccessible(error)) {
        throw error;
      }
    }
    return undefined;
  }

  private async readExact(definition: IContentSource, id: string) {
    const row = await this.readGuestRecord(definition, id);
    if (row && contentVariant(row, definition.variants)) {
      return row;
    }
    return undefined;
  }

  private async requestRows(
    read: IContentSdk["find"],
    params: IContentCollectionQuery["params"],
    limit: number,
    api?: IContentSdk,
    optionalGuestAccess = false,
    throwOnProtectedCollection = false,
  ): Promise<IRequestedRows> {
    const query = { ...params, limit };
    const reader = api ?? read;
    const entries =
      this.collectionReads.get(reader) ??
      new Map<string, Promise<IRequestedRows>>();
    this.collectionReads.set(reader, entries);
    const key = JSON.stringify(query);
    let request = entries.get(key);
    if (!request) {
      request = this.loadRows(read, query, limit, api);
      entries.set(key, request);
    }
    try {
      return await request;
    } catch (error) {
      // Only successful reads can be reused. A later required placement
      // must still observe denial of the same optional collection.
      if (entries.get(key) === request) entries.delete(key);
      if (throwOnProtectedCollection && protectedCollection(error)) {
        throw error;
      }
      if (inaccessible(error)) {
        if (
          !optionalGuestAccess ||
          Number((error as { status: number }).status) === 404
        ) {
          this.incomplete = true;
        }
        return { rows: [], count: 0 };
      }
      throw error;
    }
  }

  private async loadRows(
    read: IContentSdk["find"],
    query: IContentCollectionQuery["params"],
    limit: number,
    api?: IContentSdk,
  ): Promise<IRequestedRows> {
    this.useRead();
    const page = await this.guestRead(
      api ?? read,
      query,
      async () => {
        let confirmed = false;
        let ids: readonly string[] | undefined;
        const data = await read.call(api, {
          options: publicOptions,
          params: query,
          onCollectionRead: (sourceIds) => {
            confirmed = true;
            ids = sourceIds;
          },
        });
        return { data, ids, confirmed };
      },
      ({ data, ids, confirmed }) =>
        confirmed &&
        Array.isArray(data) &&
        data.length <= limit &&
        (!ids || ids.length === data.length) &&
        data.every((row, index) => {
          const entry = record(row);
          return entry && (!ids || ids[index] === entry.id);
        }),
    );
    const rows = page.data;
    if (!Array.isArray(rows)) {
      throw new Error("Public page content source is unavailable");
    }
    // Denied IDs still occupy positions in the source page.
    const count = Math.max(page.ids?.length ?? 0, rows.length);
    this.fetchedRows += count;
    if (count > limit || this.fetchedRows > this.limits.rows) {
      throw new Error("Public page content exceeds the row limit");
    }
    return { rows, count };
  }

  async find(read: IContentSdk["find"], query: IContentCollectionQuery) {
    if (!this.policy.modules.has(query.module) || !query.variants.length) {
      return [];
    }
    if (
      !Number.isSafeInteger(query.limit) ||
      query.limit < 1 ||
      query.limit > queryPageSize
    ) {
      throw new Error("Invalid public content collection limit");
    }
    const records: IContentRecord[] = [];
    let offset = Number(query.params?.offset ?? 0);
    if (query.paginate && (!Number.isSafeInteger(offset) || offset < 0)) {
      throw new Error("Invalid public content collection offset");
    }
    let more = true;
    while (more) {
      const params = query.paginate
        ? { ...query.params, offset }
        : query.params;
      const { rows: values, count } = await this.requestRows(
        read,
        params,
        query.limit,
      );
      for (const value of values) {
        const row = record(value);
        if (row && isPublicContentRecord(row, query.variants)) {
          records.push(structuredClone(row));
        }
      }
      more = Boolean(query.paginate && count === query.limit);
      offset += query.limit;
    }
    return records;
  }

  async read<TInput, TResult>(
    module: string,
    action: (props: {
      data: TInput;
      options: typeof publicOptions;
    }) => Promise<TResult>,
    data: TInput,
  ): Promise<TResult | undefined> {
    if (!this.policy.modules.has(module)) return undefined;
    this.operationReads += 1;
    if (this.operationReads > this.limits.operationReads) {
      throw new Error("Public page content exceeds the operation read limit");
    }
    try {
      return await action({ data, options: publicOptions });
    } catch (error) {
      if (!inaccessible(error)) throw error;
      this.incomplete = true;
      return undefined;
    }
  }

  private async findByValues(
    api: IContentEdge["api"],
    column: string,
    ids: string[],
    variants: readonly string[],
    ordered: boolean,
    pageSize = queryPageSize,
    optionalGuestAccess = false,
    throwOnProtectedCollection = false,
  ): Promise<IContentRecord[]> {
    const records: IContentRecord[] = [];
    let offset = 0;
    let more = true;
    while (more) {
      const { rows: values, count } = await this.requestRows(
        api.find,
        {
          filters: {
            and: [
              { column, method: "inArray", value: ids },
              { column: "variant", method: "inArray", value: variants },
            ],
          },
          orderBy: {
            and: [
              ...(ordered ? [{ column: "orderIndex", method: "asc" }] : []),
              { column: "id", method: "asc" },
            ],
          },
          offset,
        },
        pageSize,
        api,
        optionalGuestAccess,
        throwOnProtectedCollection,
      );
      for (const value of values) {
        const row = record(value);
        if (
          row &&
          typeof row[column] === "string" &&
          ids.includes(row[column]) &&
          isPublicContentRecord(row, variants) &&
          (!ordered || Number.isSafeInteger(row.orderIndex))
        ) {
          records.push(row);
        }
      }
      more = count === pageSize && pageSize === queryPageSize;
      offset += pageSize;
    }
    return records;
  }

  private async readEdges(edge: IContentEdge, parents: INode[]) {
    const rows = this.edges.get(edge) ?? new Map<string, IContentRecord[]>();
    this.edges.set(edge, rows);
    const missing = [...new Set(parents.map(({ row }) => row.id))].filter(
      (id) => !rows.has(id),
    );
    const optionalGuestAccess = [...edge.variants.values()]
      .flat()
      .filter((placement) =>
        parents.some((parent) => this.usesPlacement(parent, placement)),
      )
      .every((placement) => placement.optionalGuestAccess);
    for (let offset = 0; offset < missing.length; offset += queryBatchSize) {
      const ids = missing.slice(offset, offset + queryBatchSize);
      const values = await this.findByValues(
        edge.api,
        edge.parentKey,
        ids,
        [...edge.variants.keys()],
        true,
        queryPageSize,
        optionalGuestAccess,
      );
      for (const id of ids) {
        rows.set(id, []);
      }
      for (const row of values) {
        rows.get(String(row[edge.parentKey]))?.push(row);
      }
    }
  }

  private async readNodes(source: string, ids: Set<string>) {
    const definition = this.policy.sources.get(source);
    if (!definition?.api) {
      return;
    }
    const rows =
      this.nodes.get(source) ?? new Map<string, IContentRecord | undefined>();
    this.nodes.set(source, rows);
    for (const binding of this.routeRecords.values()) {
      if (binding.ref.source === source && ids.has(binding.ref.id)) {
        rows.set(binding.ref.id, binding.row);
      }
    }
    const missing = [...ids].filter((id) => !rows.has(id));
    if (definition.requireExactRead) {
      const exactBatchSize = 4;
      for (let offset = 0; offset < missing.length; offset += exactBatchSize) {
        await Promise.all(
          missing.slice(offset, offset + exactBatchSize).map(async (id) => {
            rows.set(id, await this.readExact(definition, id));
          }),
        );
      }
      return;
    }
    for (let offset = 0; offset < missing.length; offset += queryBatchSize) {
      const batch = missing.slice(offset, offset + queryBatchSize);
      const values = await this.findByValues(
        definition.api,
        "id",
        batch,
        Object.keys(definition.variants),
        false,
      );
      for (const id of batch) {
        rows.set(id, undefined);
      }
      for (const row of values) {
        rows.set(row.id, row);
      }
    }
  }

  private placementRefs(parent: INode, definition: IContentSource) {
    const placements: Array<{ edge: IContentRecord; child: IPlacementRef }> =
      [];
    for (const edge of definition.edges ?? []) {
      const rows = this.edges.get(edge)?.get(parent.row.id) ?? [];
      for (const row of rows) {
        for (const placement of edge.variants.get(row.variant) ?? []) {
          if (!this.usesPlacement(parent, placement)) {
            continue;
          }
          const source =
            typeof placement.source === "string"
              ? placement.source
              : placement.source(row);
          const id = row[placement.childKey];
          if (source && typeof id === "string") {
            placements.push({
              edge: row,
              child: {
                source,
                id,
                view: placement.view,
                project: placement.childProject,
                scope: placement.scope,
                placement: {
                  relation: edge.relation,
                  row,
                  render: placement.render,
                },
              },
            });
          }
        }
      }
    }
    return placements
      .sort((a, b) => relationOrder(a.edge, b.edge))
      .map(({ child }) => child);
  }

  private usesPlacement(parent: INode, placement: IContentRelationVariant) {
    return (
      parent.view !== "link" &&
      placement.render !== renderMarkdownHidden &&
      (placement.parentView === "all" ||
        placement.parentView === parent.view) &&
      (!placement.parentVariants ||
        placement.parentVariants.includes(parent.row.variant))
    );
  }

  private async loadPlacements(parents: INode[]) {
    const queries = new Map<IContentEdge, INode[]>();
    for (const parent of parents) {
      const definition = this.policy.sources.get(parent.source);
      const variant =
        definition && contentVariant(parent.row, definition.variants);
      if (
        !definition ||
        !variant ||
        variant.leaf ||
        this.hiddenRenderer(parent, variant)
      ) {
        continue;
      }
      for (const edge of definition.edges) {
        if (
          ![...edge.variants.values()].some((placements) =>
            placements.some((placement) =>
              this.usesPlacement(parent, placement),
            ),
          )
        ) {
          continue;
        }
        const group = queries.get(edge) ?? [];
        group.push(parent);
        queries.set(edge, group);
      }
    }
    await Promise.all(
      [...queries].map(([edge, group]) => this.readEdges(edge, group)),
    );
  }

  private childRefs(parent: INode, refs: readonly IPlacementRef[]) {
    return refs.filter(
      ({ source, id }) =>
        this.policy.sources.has(source) &&
        uuid.test(id) &&
        !parent.ancestors.has(source + ":" + id),
    );
  }

  private async loadTargets(refs: IContentChildRef[][], depth: number) {
    const targets = new Map<string, Set<string>>();
    for (const group of refs) {
      for (const { source, id } of group) {
        const ids = targets.get(source) ?? new Set<string>();
        ids.add(id);
        targets.set(source, ids);
      }
    }
    if (depth >= this.limits.depth && targets.size) {
      throw new Error("Public page content exceeds the depth limit");
    }
    await Promise.all(
      [...targets].map(([source, ids]) => this.readNodes(source, ids)),
    );
  }

  private readTarget(ref: IContentChildRef) {
    const row = this.nodes.get(ref.source)?.get(ref.id);
    const definition = this.policy.sources.get(ref.source);
    const variant =
      row && definition && contentVariant(row, definition.variants);
    if (row && variant && (!ref.view || contentFields(variant, ref.view))) {
      return row;
    }
    return undefined;
  }

  private async loadChildren(parents: INode[], depth: number) {
    await this.loadPlacements(parents);
    const refs = parents.map((parent) => {
      const definition = this.policy.sources.get(parent.source);
      return definition
        ? this.childRefs(parent, this.placementRefs(parent, definition))
        : [];
    });
    await this.loadTargets(refs, depth);

    const extra = await Promise.all(
      parents.map(async (parent, index) => {
        const definition = this.policy.sources.get(parent.source);
        const variant =
          definition && contentVariant(parent.row, definition.variants);
        if (
          !variant ||
          variant.leaf ||
          parent.view ||
          this.hiddenRenderer(parent, variant)
        ) {
          return [];
        }
        if (
          variant.requiresChild &&
          !refs[index].some(
            (ref) =>
              ref.source === variant.requiresChild && this.readTarget(ref),
          )
        ) {
          parent.blocked = true;
          return [];
        }
        const route =
          variant.routeChild && this.routeBinding(variant.routeChild);
        const children = (await variant.children?.(this, parent.row)) ?? [];
        if (children.length > this.limits.nodes) {
          throw new Error("Public page content exceeds the node limit");
        }
        const placements = route
          ? [
              {
                ...route.ref,
                view: variant.routeChildView,
                project: variant.routeChildProject,
              },
              ...children,
            ]
          : children;
        return this.childRefs(parent, placements);
      }),
    );
    await this.loadTargets(extra, depth);

    const children: INode[] = [];
    for (const [index, parent] of parents.entries()) {
      if (parent.blocked) {
        continue;
      }
      for (const ref of [...refs[index], ...extra[index]]) {
        const row = this.readTarget(ref);
        if (!row) {
          continue;
        }
        this.visitedNodes += 1;
        if (this.visitedNodes > this.limits.nodes) {
          throw new Error("Public page content exceeds the node limit");
        }
        const ancestors = new Set(parent.ancestors);
        ancestors.add(ref.source + ":" + ref.id);
        const child: INode = {
          ...ref,
          scope: parent.scope ?? ref.scope,
          row,
          children: [],
          ancestors,
        };
        parent.children.push(child);
        children.push(child);
      }
    }
    return children;
  }

  private hiddenRenderer(
    node: INode,
    variant: IContentModel["variants"][string],
  ) {
    const render = node.view
      ? contentFields(variant, node.view)?.render
      : variant.render;
    return render === renderMarkdownHidden;
  }

  private projectBlocks(
    row: IContentRecord,
    fields: IContentFields | undefined,
    output: MarkdownOutput,
    linkPath?: string,
  ) {
    const blocks = recordBlocks(
      row,
      fields,
      this.language,
      { use: (characters) => this.useText(characters) },
      linkPath,
    );
    return Object.freeze(output.blocks(blocks));
  }

  private async renderNode(
    node: INode,
    output: MarkdownOutput,
    routeKeys: ReadonlySet<string>,
    chrome: IPageContentBlock[],
  ): Promise<IPageContentBlock[]> {
    const definition = this.policy.sources.get(node.source);
    const variant = definition && contentVariant(node.row, definition.variants);
    if (
      !definition ||
      !variant ||
      node.blocked ||
      this.hiddenRenderer(node, variant)
    ) {
      return [];
    }

    const children: IContentRenderChild[] = [];
    for (const child of node.children) {
      const blocks = await this.renderNode(child, output, routeKeys, chrome);
      if (node.scope === child.scope) {
        children.push(this.childSlot(child, blocks));
      } else {
        chrome.push(...blocks);
      }
    }

    const fields = contentFields(variant, node.view);
    const placementProjected = await node.project?.(this, node.row);
    // A linked view can supply its price/data projection in the owning
    // consumer. Without one, retain the standalone view's projection.
    const projection = node.view
      ? placementProjected === undefined
        ? fields?.project
        : undefined
      : variant.project;
    const projected = await projection?.(this, node.row);
    const row = { ...node.row, ...projected, ...placementProjected };
    const project = (selection: IContentFields) =>
      this.projectBlocks(row, selection, output, node.linkPath);
    const data = rendererData(row);
    const active = new Set<string>();
    const renderVariant = (
      name: string,
      slots: readonly IContentRenderChild[] = children,
    ): readonly IPageContentBlock[] => {
      if (active.has(name) || active.size >= this.limits.depth) {
        return [];
      }
      const configured = contentVariant(
        name === node.row.variant ? node.row : { ...node.row, variant: name },
        definition.variants,
      );
      if (!configured) {
        return [];
      }
      const fields = contentFields(configured, node.view);
      if (node.view && !fields) {
        return [];
      }
      const render =
        (node.view ? fields?.render : configured.render) ??
        renderMarkdownDefault;
      active.add(name);
      try {
        const rendered = render({
          data,
          language: this.language,
          view: node.view,
          blocks: fields ? project(fields) : [],
          children: slots,
          project,
          renderVariant,
        });
        return output.blocks(rendered);
      } finally {
        active.delete(name);
      }
    };

    const blocks = renderVariant(node.row.variant);
    if (!node.scope) {
      const key = node.source + ":" + node.id;
      if (routeKeys.has(key)) {
        output.markRoute(key, blocks);
      }
    }

    const placement = node.placement;
    if (!placement?.render) {
      return [...blocks];
    }
    const rendered = placement.render({
      data: rendererData(placement.row),
      language: this.language,
      view: node.view,
      blocks: [],
      children: [this.childSlot(node, blocks)],
      project: (fields) => this.projectBlocks(placement.row, fields, output),
    });
    return output.blocks(rendered);
  }

  private childSlot(
    node: INode,
    blocks: readonly IPageContentBlock[],
  ): IContentRenderChild {
    return Object.freeze({
      source: node.source,
      id: node.id,
      view: node.view,
      relation: node.placement?.relation,
      relationVariant: node.placement?.row.variant,
      blocks: Object.freeze(blocks),
    });
  }

  async blocks(source: string, value: unknown) {
    const row = record(value);
    const definition = this.policy.sources.get(source);
    if (!row || !definition || !contentVariant(row, definition.variants)) {
      return undefined;
    }
    const root: INode = {
      source,
      id: row.id,
      row,
      children: [],
      ancestors: new Set([source + ":" + row.id]),
    };
    let parents = [root];
    let depth = 0;
    while (parents.length) {
      parents = await this.loadChildren(parents, depth);
      depth += 1;
    }
    const output = new MarkdownOutput(this.limits);
    const chrome: IPageContentBlock[] = [];
    const routeKeys = new Set(
      [...this.routeRecords.values()].map(
        ({ ref }) => ref.source + ":" + ref.id,
      ),
    );
    const blocks = await this.renderNode(root, output, routeKeys, chrome);
    const published = output.publishedRoutes(blocks, chrome);
    if ([...routeKeys].some((key) => !published.has(key))) {
      return undefined;
    }
    return {
      blocks,
      ...(chrome.length && { chrome }),
      ...(this.partial && { partial: true }),
    };
  }
}
