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

export const defaultContentLimits = {
  nodes: 512,
  depth: 12,
  reads: 96,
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

function inaccessible(error: unknown): boolean {
  return (
    !!error &&
    typeof error === "object" &&
    "status" in error &&
    [401, 403, 404].includes(Number(error.status))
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
  private exactReads = 0;
  private fetchedRows = 0;
  private visitedNodes = 1;
  private textNodes = 0;
  private characters = 0;
  private readonly routeRecords = new Map<string, IRouteBinding>();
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
  ) {}

  async resolveParams(params: IRouteParams): Promise<boolean> {
    this.routeRecords.clear();
    const entries = Object.entries(params);
    if (entries.length > this.limits.exactReads) {
      return false;
    }
    for (const [key, value] of entries) {
      const binding = await this.resolveBinding(key, value);
      if (!binding) {
        this.routeRecords.clear();
        return false;
      }
      this.routeRecords.set(key, binding);
    }
    return true;
  }

  private async resolveBinding(key: string, encoded: string | undefined) {
    const separator = key.lastIndexOf(".");
    const source = this.policy.routeSources.get(key.slice(0, separator));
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

    let id = value;
    if (column === "slug") {
      const rows = await this.findByValues(
        definition.api,
        column,
        [value],
        Object.keys(definition.variants),
        false,
        2,
      );
      if (rows.length !== 1 || rows[0].slug !== value) {
        return;
      }
      id = rows[0].id;
    }
    const row = await this.readExact(definition, id);
    if (!row || row[column] !== value) {
      return;
    }
    return { ref: { source, id: row.id }, row };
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

  private async readExact(definition: IContentSource, id: string) {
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
      if (row?.id === id && contentVariant(row, definition.variants)) {
        return row;
      }
    } catch (error) {
      if (!inaccessible(error)) {
        throw error;
      }
    }
    return undefined;
  }

  private async requestRows(
    read: IContentSdk["find"],
    params: IContentCollectionQuery["params"],
    limit: number,
    api?: IContentSdk,
  ) {
    this.useRead();
    let rows: unknown[] | undefined;
    let positions: number | undefined;
    const query = { ...params, limit };
    try {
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
      rows = page.data;
      positions = page.ids?.length;
    } catch (error) {
      if (inaccessible(error)) {
        return { rows: [], count: 0 };
      }
      throw error;
    }
    if (!Array.isArray(rows)) {
      throw new Error("Public page content source is unavailable");
    }
    // Denied IDs still occupy positions in the source page.
    const count = Math.max(positions ?? 0, rows.length);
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
    const { rows: values } = await this.requestRows(
      read,
      query.params,
      query.limit,
    );
    const records: IContentRecord[] = [];
    for (const value of values) {
      const row = record(value);
      if (row && isPublicContentRecord(row, query.variants)) {
        records.push(row);
      }
    }
    return records;
  }

  private async findByValues(
    api: IContentEdge["api"],
    column: string,
    ids: string[],
    variants: readonly string[],
    ordered: boolean,
    pageSize = queryPageSize,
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
    for (let offset = 0; offset < missing.length; offset += queryBatchSize) {
      const ids = missing.slice(offset, offset + queryBatchSize);
      const values = await this.findByValues(
        edge.api,
        edge.parentKey,
        ids,
        [...edge.variants.keys()],
        true,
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
          ? [{ ...route.ref, view: variant.routeChildView }, ...children]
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
    const projected =
      !node.view && (fields || variant.render)
        ? await variant.project?.(this, node.row)
        : undefined;
    const row = projected ? { ...node.row, ...projected } : node.row;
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
    return chrome.length ? { blocks, chrome } : { blocks };
  }
}
