import { internationalization } from "@sps/shared-configuration";
import { resolveSeoRoute, type IRouteParams } from "@sps/shared-utils";
import type {
  IPageContentBlock,
  IPageContentResult,
  IResolvedPage,
} from "@sps/host/models/page/sdk/model";
import {
  contentPolicy,
  type IContentEdge,
  type IContentPolicy,
  type IContentRecord,
  type IContentSource,
} from "./graph";
import {
  inaccessible,
  isPublic,
  notFound,
  record,
  recordBlocks,
  relationOrder,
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
  exactReads: 16,
  rows: 1600,
  textNodes: 16000,
  characters: 400000,
};

const queryBatchSize = 48;
const queryPageSize = 100;
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

interface INode {
  source: string;
  row: IContentRecord;
  children: INode[];
  ancestors: ReadonlySet<string>;
}

interface IChildRef {
  source: string;
  id: string;
}

export class Service {
  protected policy: IContentPolicy = contentPolicy;

  constructor(private readonly pages: IPageReader) {}

  protected createLimits() {
    return { ...defaultLimits };
  }

  async resolve(url: string): Promise<IPageContentResult> {
    const route = resolveSeoRoute(
      url,
      internationalization.languages.map(({ code }) => code),
      internationalization.defaultLanguage.code,
    );
    const limits = this.createLimits();
    const context = new DocumentRead(this.policy, limits);
    const resolved = await this.pages.findByUrl({
      url: route.pathname,
      maxPages: limits.pages,
      resolveParams: (params) => context.resolveParams(params),
    });
    const page = record(resolved);
    if (!page || !isPublic(page, this.policy.sources.page.variants)) {
      notFound();
    }

    const blocks = await context.blocks(page, route.language);
    if (!blocks.length) {
      notFound();
    }
    return { language: route.language, blocks };
  }
}

/** Cache rows per request and batch each traversal level before rendering it. */
class DocumentRead {
  private reads = 0;
  private exactReads = 0;
  private fetchedRows = 0;
  private visitedNodes = 1;
  private textNodes = 0;
  private characters = 0;
  private readonly routeRecords = new Map<string, IContentRecord>();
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
  ) {}

  async resolveParams(params: IRouteParams): Promise<boolean> {
    this.routeRecords.clear();
    const entries = Object.entries(params);
    if (!entries.length) {
      return true;
    }
    if (entries.length !== 1) {
      return false;
    }
    const [key, encoded] = entries[0];
    const separator = key.lastIndexOf(".");
    const source = this.policy.routeSources[key.slice(0, separator)];
    const column = key.slice(separator + 1);
    const definition = this.policy.sources[source];
    if (
      !definition?.api?.findById ||
      !encoded ||
      !["id", "slug"].includes(column)
    ) {
      return false;
    }
    let value: string;
    try {
      value = decodeURIComponent(encoded);
    } catch {
      return false;
    }
    if (
      !value ||
      value.length > 255 ||
      (column === "id" && !uuid.test(value))
    ) {
      return false;
    }

    let id = value;
    if (column === "slug") {
      const rows = await this.find(
        definition.api,
        column,
        [value],
        definition.variants,
        false,
        2,
      );
      if (rows.length !== 1 || rows[0].slug !== value) {
        return false;
      }
      id = rows[0].id;
    }
    const row = await this.readExact(definition, id);
    if (!row || row[column] !== value) {
      return false;
    }
    this.routeRecords.set(source, row);
    return true;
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
      if (row?.id === id && isPublic(row, definition.variants)) {
        return row;
      }
    } catch (error) {
      if (!inaccessible(error)) {
        throw error;
      }
    }
    return undefined;
  }

  private async find(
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
      this.useRead();
      let values: unknown[] | undefined;
      try {
        values = await api.find({
          options: publicOptions,
          params: {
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
            limit: pageSize,
            offset,
          },
        });
      } catch (error) {
        if (inaccessible(error)) {
          return [];
        }
        throw error;
      }
      if (!Array.isArray(values)) {
        throw new Error("Public page content source is unavailable");
      }
      this.fetchedRows += values.length;
      if (values.length > pageSize || this.fetchedRows > this.limits.rows) {
        throw new Error("Public page content exceeds the row limit");
      }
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
      const values = await this.find(
        edge.api,
        edge.parentKey,
        ids,
        edge.variants,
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
    const definition = this.policy.sources[source];
    if (!definition?.api) {
      return;
    }
    const rows =
      this.nodes.get(source) ?? new Map<string, IContentRecord | undefined>();
    this.nodes.set(source, rows);
    const routeRecord = this.routeRecords.get(source);
    if (routeRecord) {
      rows.set(routeRecord.id, routeRecord);
    }
    const missing = [...ids].filter((id) => !rows.has(id));
    if (definition.requireExactRead) {
      for (const id of missing) {
        const row = await this.readExact(definition, id);
        rows.set(id, row);
      }
      return;
    }
    for (let offset = 0; offset < missing.length; offset += queryBatchSize) {
      const batch = missing.slice(offset, offset + queryBatchSize);
      const values = await this.find(
        definition.api,
        "id",
        batch,
        definition.variants,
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

  private childRefs(parent: INode, definition: IContentSource): IChildRef[] {
    const placements: Array<{ edge: IContentRecord; child: IChildRef }> = [];
    for (const edge of definition.edges ?? []) {
      if (
        edge.parentVariants &&
        !edge.parentVariants.includes(parent.row.variant)
      ) {
        continue;
      }
      const rows = this.edges.get(edge)?.get(parent.row.id) ?? [];
      for (const row of rows) {
        const source =
          typeof edge.source === "string" ? edge.source : edge.source(row);
        const id = row[edge.childKey];
        if (source && typeof id === "string" && uuid.test(id)) {
          placements.push({ edge: row, child: { source, id } });
        }
      }
    }
    const children = placements
      .sort((a, b) => relationOrder(a.edge, b.edge))
      .map(({ child }) => child);
    const source = definition.routeChildren?.[parent.row.variant];
    const target = source && this.routeRecords.get(source);
    if (target) {
      children.push({ source, id: target.id });
    }
    return children.filter(
      ({ source, id }) => !parent.ancestors.has(source + ":" + id),
    );
  }

  private async loadChildren(parents: INode[], depth: number) {
    const queries = new Map<IContentEdge, INode[]>();
    for (const parent of parents) {
      for (const edge of this.policy.sources[parent.source].edges ?? []) {
        if (
          edge.parentVariants &&
          !edge.parentVariants.includes(parent.row.variant)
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

    const refs = parents.map((parent) =>
      this.childRefs(parent, this.policy.sources[parent.source]),
    );
    if (
      depth >= this.limits.depth &&
      refs.some((children) => children.length)
    ) {
      throw new Error("Public page content exceeds the depth limit");
    }
    const targets = new Map<string, Set<string>>();
    for (const group of refs) {
      for (const { source, id } of group) {
        const ids = targets.get(source) ?? new Set<string>();
        ids.add(id);
        targets.set(source, ids);
      }
    }
    await Promise.all(
      [...targets].map(([source, ids]) => this.readNodes(source, ids)),
    );

    const children: INode[] = [];
    for (const [index, parent] of parents.entries()) {
      for (const { source, id } of refs[index]) {
        const row = this.nodes.get(source)?.get(id);
        if (!row) {
          continue;
        }
        this.visitedNodes += 1;
        if (this.visitedNodes > this.limits.nodes) {
          throw new Error("Public page content exceeds the node limit");
        }
        const ancestors = new Set(parent.ancestors);
        ancestors.add(source + ":" + id);
        const child: INode = { source, row, children: [], ancestors };
        parent.children.push(child);
        children.push(child);
      }
    }
    return children;
  }

  async blocks(page: IContentRecord, language: string) {
    const root: INode = {
      source: "page",
      row: page,
      children: [],
      ancestors: new Set(["page:" + page.id]),
    };
    let parents = [root];
    let depth = 0;
    while (parents.length) {
      parents = await this.loadChildren(parents, depth);
      depth += 1;
    }
    if (
      [...this.routeRecords].some(
        ([source, row]) => this.nodes.get(source)?.get(row.id) !== row,
      )
    ) {
      notFound();
    }

    const budget = { use: (characters?: number) => this.useText(characters) };
    const blocks: IPageContentBlock[] = [];
    const publish = (node: INode) => {
      blocks.push(
        ...recordBlocks(
          node.row,
          this.policy.sources[node.source].fields,
          language,
          budget,
        ),
      );
      for (const child of node.children) {
        publish(child);
      }
    };
    publish(root);
    return blocks;
  }
}
