import type {
  IContentChildRef,
  IContentCollectionQuery,
  IContentModel,
  IContentModule,
  IContentReadContext,
  IContentRecord,
  IContentRelationVariant,
  IContentSdk,
} from "@sps/shared-backend-api";
import { internationalization } from "@sps/shared-configuration";
import { contentModules } from "@sps/host/backend/app/api/src/lib/content-modules";
import { resolveSeoRoute, type IRouteParams } from "@sps/shared-utils";
import type {
  IPageContentBlock,
  IPageContentResult,
  IResolvedPage,
} from "@sps/host/models/page/sdk/model";
import {
  createContentPolicy,
  pageSource,
  type IContentEdge,
  type IContentPolicy,
  type IContentSource,
} from "./graph";
import {
  inaccessible,
  isPublic,
  notFound,
  projection,
  record,
  recordBlocks,
  relationOrder,
  variantOf,
} from "./utils";

interface IPageReader {
  findByUrl(props: {
    url: string;
    maxPages: number;
    resolveParams: (params: IRouteParams) => Promise<boolean>;
  }): Promise<IResolvedPage | undefined>;
}

const publicOptions = {
  cache: "no-store",
  credentials: "omit",
  redirect: "error",
  headers: { "Cache-Control": "no-store", "X-SPS-Consistency": "1" },
} as const;

const defaultLimits = {
  pages: 1024,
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

export class Service {
  protected registries: Readonly<Record<string, IContentModule>> =
    contentModules;
  private policy?: IContentPolicy;
  private mountedModules?: ReadonlySet<string>;
  private moduleOverrides?: Readonly<Record<string, IContentModule>>;

  constructor(private readonly pages: IPageReader) {}

  configureModules(
    modules: ReadonlySet<string>,
    registries?: Readonly<Record<string, IContentModule>>,
  ) {
    if (
      modules !== this.mountedModules ||
      registries !== this.moduleOverrides
    ) {
      this.policy = createContentPolicy(
        { ...this.registries, ...registries },
        modules,
      );
      this.mountedModules = modules;
      this.moduleOverrides = registries;
    }
  }

  private get effectivePolicy() {
    return (this.policy ??= createContentPolicy(this.registries));
  }

  searchSource(name: string): IContentModel | undefined {
    const policy = this.effectivePolicy;
    const entity = policy.routeSources.get(name);
    return entity ? policy.sources.get(entity) : undefined;
  }

  protected createLimits() {
    return { ...defaultLimits };
  }

  async resolve(url: string): Promise<IPageContentResult> {
    const policy = this.effectivePolicy;
    const route = resolveSeoRoute(
      url,
      internationalization.languages.map(({ code }) => code),
      internationalization.defaultLanguage.code,
    );
    const limits = this.createLimits();
    const context = new DocumentRead(
      policy,
      limits,
      route.pathname,
      route.language,
    );
    const resolved = await this.pages.findByUrl({
      url: route.pathname,
      maxPages: limits.pages,
      resolveParams: (params) => context.resolveParams(params),
    });
    const page = record(resolved);
    const definition = policy.sources.get(pageSource);
    if (!page || !definition || !variantOf(page, definition.variants)) {
      notFound();
    }

    const result = await context.blocks(page);
    if (!result.blocks.length) {
      notFound();
    }
    return { language: route.language, ...result };
  }
}

/** Cache rows per request and batch each traversal level before rendering it. */
class DocumentRead implements IContentReadContext {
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
    private readonly limits: typeof defaultLimits,
    readonly pathname: string,
    readonly language: string,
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
      const response = await definition.api.findById({
        id,
        options: publicOptions,
      });
      const row = record(response);
      if (row?.id === id && variantOf(row, definition.variants)) {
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
  ) {
    this.useRead();
    let rows: unknown[] | undefined;
    try {
      rows = await read({
        options: publicOptions,
        params: { ...params, limit },
      });
    } catch (error) {
      if (inaccessible(error)) {
        return [];
      }
      throw error;
    }
    if (!Array.isArray(rows)) {
      throw new Error("Public page content source is unavailable");
    }
    this.fetchedRows += rows.length;
    if (rows.length > limit || this.fetchedRows > this.limits.rows) {
      throw new Error("Public page content exceeds the row limit");
    }
    return rows;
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
    const values = await this.requestRows(read, query.params, query.limit);
    const records: IContentRecord[] = [];
    for (const value of values) {
      const row = record(value);
      if (row && isPublic(row, query.variants)) {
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
      const values = await this.requestRows(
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
      );
      for (const value of values) {
        const row = record(value);
        if (
          row &&
          typeof row[column] === "string" &&
          ids.includes(row[column]) &&
          isPublic(row, variants) &&
          (!ordered || Number.isSafeInteger(row.orderIndex))
        ) {
          records.push(row);
        }
      }
      more = values.length === pageSize && pageSize === queryPageSize;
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
      if (!definition || variantOf(parent.row, definition.variants)?.leaf) {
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
    const variant = row && definition && variantOf(row, definition.variants);
    if (row && variant && (!ref.view || projection(variant, ref.view))) {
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
          definition && variantOf(parent.row, definition.variants);
        if (!variant || variant.leaf || parent.view) {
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

  async blocks(page: IContentRecord) {
    const root: INode = {
      source: pageSource,
      id: page.id,
      row: page,
      children: [],
      ancestors: new Set([pageSource + ":" + page.id]),
    };
    let parents = [root];
    let depth = 0;
    while (parents.length) {
      parents = await this.loadChildren(parents, depth);
      depth += 1;
    }
    const budget = { use: (characters?: number) => this.useText(characters) };
    const blocks: IPageContentBlock[] = [];
    const chrome: IPageContentBlock[] = [];
    const published = new Set<string>();
    const publish = async (node: INode) => {
      if (node.blocked) {
        return;
      }
      const definition = this.policy.sources.get(node.source);
      const variant = definition && variantOf(node.row, definition.variants);
      if (!variant) {
        return;
      }
      if (!node.scope) {
        published.add(node.source + ":" + node.id);
      }
      const fields = projection(variant, node.view);
      const projected =
        fields && !node.view
          ? await variant.project?.(this, node.row)
          : undefined;
      const target = node.scope === "chrome" ? chrome : blocks;
      target.push(
        ...recordBlocks(
          projected ? { ...node.row, ...projected } : node.row,
          fields,
          this.language,
          budget,
          node.linkPath,
        ),
      );
      for (const child of node.children) {
        await publish(child);
      }
    };
    await publish(root);
    if (
      [...this.routeRecords.values()].some(
        ({ ref }) => !published.has(ref.source + ":" + ref.id),
      )
    ) {
      notFound();
    }
    return chrome.length ? { blocks, chrome } : { blocks };
  }
}
