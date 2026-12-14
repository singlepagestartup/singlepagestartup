import { POPULATE_LIMITS } from "@sps/shared-utils";
import type { FindServiceProps } from "../../../../services/interfaces";
import type { IPopulateLink, IPopulateSource, TRow } from "./links";

export { createPopulateRegistry, type IPopulateLink } from "./links";

/** Supplied only by an owning service. Never deserialize this from HTTP. */
export interface IPopulateBranch {
  read?: (ids: string[], limit: number) => Promise<TRow[]>;
  children?: Readonly<Record<string, IPopulateBranch>>;
}

interface IStep {
  source: IPopulateSource;
  params: NonNullable<FindServiceProps["params"]>;
  branch?: IPopulateBranch;
  ids?: string[];
  depth: number;
}

interface INode {
  row: TRow;
  bytes: number;
  children: Map<string, INode[] | INode | null>;
}

/** One operation per request. Batch each edge, then expand each placement
 * separately so a cycle on one path never suppresses a sibling placement. */
export class Action {
  private remaining = { ...POPULATE_LIMITS };
  private readBytes = 0;
  private readonly nodes = new Map<IPopulateSource, Map<string, INode>>();
  private readonly path = new Set<INode>();

  async execute(
    source: IPopulateSource,
    props: FindServiceProps,
    branch?: IPopulateBranch,
  ) {
    const { filters, orderBy, offset, limit } = props.params ?? {};
    const roots = await this.visit({
      source,
      params: { filters, orderBy, offset, limit },
      branch,
      depth: 0,
    });
    return this.expand(roots);
  }

  private async visit({
    source,
    params,
    branch,
    ids,
    depth,
  }: IStep): Promise<INode[]> {
    const config = source.repository.configuration?.repository;
    if (config?.sensitive) return [];
    const links = source.populateLinks();
    const targets = links.filter((link) => !link.many);
    // An unmounted or ambiguous right endpoint cannot be checked for visibility.
    if (config?.seed.type === "relation" && targets.length === 0) return [];
    if (depth >= POPULATE_LIMITS.depth || --this.remaining.reads < 0) {
      throw new Error("Validation error. Populate traversal limit exceeded");
    }
    const requested = Number(params.limit ?? this.remaining.rows + 1);
    if (!Number.isSafeInteger(requested) || requested < 0) {
      throw new Error("Validation error. Invalid populate limit");
    }
    // One extra row distinguishes a complete branch from a truncated one.
    const limit = Math.min(requested, this.remaining.rows + 1);
    const records = branch?.read
      ? await branch.read(ids ?? [], limit)
      : await source.readPopulateRows({ params: { ...params, limit } });
    this.remaining.rows -= records.length;
    if (this.remaining.rows < 0) {
      throw new Error("Validation error. Populate row limit exceeded");
    }
    if (!records.length) return [];

    // A scoped reader may return content unavailable to the default reader.
    // Never use it to satisfy another path, even for the same table and ID.
    const known = branch
      ? new Map<string, INode>()
      : (this.nodes.get(source) ?? new Map<string, INode>());
    if (!branch) this.nodes.set(source, known);
    const fresh: INode[] = [];
    const nodes = records.flatMap((record) => {
      const row = config?.outputSchema
        ? config.outputSchema.parse(record)
        : record;
      if (
        targets.length &&
        !targets.some((link) => !link.matches || link.matches(row))
      )
        return [];
      const previous = typeof row.id === "string" && known.get(row.id);
      if (previous) return previous;
      const node: INode = {
        row,
        bytes: Buffer.byteLength(JSON.stringify(row)) + 1,
        children: new Map(),
      };
      this.readBytes += node.bytes;
      if (this.readBytes > POPULATE_LIMITS.bytes) {
        throw new Error("Validation error. Populate size limit exceeded");
      }
      if (typeof row.id === "string") known.set(row.id, node);
      fresh.push(node);
      return node;
    });
    if (!fresh.length) return nodes;

    if (
      branch?.children &&
      Object.keys(branch.children).some(
        (key) => !links.some((link) => link.field === key),
      )
    ) {
      throw new Error("Validation error. Unknown populate relation");
    }
    for (const link of links) {
      if (branch?.children && !Object.hasOwn(branch.children, link.field))
        continue;
      await this.attach(fresh, link, depth + 1, branch?.children?.[link.field]);
    }
    return nodes;
  }

  private async attach(
    nodes: INode[],
    link: IPopulateLink,
    depth: number,
    branch?: IPopulateBranch,
  ) {
    const { field, sourceKey, targetKey, many, service, matches } = link;
    const parents = matches ? nodes.filter((node) => matches(node.row)) : nodes;
    const ids = [
      ...new Set(
        parents
          .map(({ row }) => row[sourceKey])
          .filter((id): id is string => typeof id === "string"),
      ),
    ];
    const byId = new Map<string, INode[]>();
    if (ids.length) {
      const orderBy: NonNullable<FindServiceProps["params"]>["orderBy"] = {
        and: [{ column: "id", method: "asc" }],
      };
      if (many && service.describe()?.columns.includes("orderIndex")) {
        orderBy.and.unshift({ column: "orderIndex", method: "asc" });
      }
      const children = await this.visit({
        source: service,
        ids,
        branch,
        depth,
        params: {
          filters: {
            and: [{ column: targetKey, method: "inArray", value: ids }],
          },
          orderBy,
        },
      });
      for (const child of children) {
        const key = child.row[targetKey];
        if (typeof key !== "string") continue;
        const group = byId.get(key) ?? [];
        group.push(child);
        byId.set(key, group);
      }
    }
    for (const parent of parents) {
      const values = byId.get(String(parent.row[sourceKey])) ?? [];
      parent.children.set(field, many ? values : (values[0] ?? null));
    }
  }

  private expand(nodes: INode[]): TRow[] {
    const rows: TRow[] = [];
    for (const node of nodes) {
      const row = this.materialize(node);
      if (row) rows.push(row);
    }
    return rows;
  }

  private materialize(node: INode): TRow | undefined {
    if (this.path.has(node)) return;
    if (this.path.size >= POPULATE_LIMITS.depth) {
      throw new Error("Validation error. Populate traversal limit exceeded");
    }
    this.path.add(node);
    try {
      // Charge every copy, including repeated subtrees, before expanding it.
      this.remaining.bytes -= node.bytes;
      const row = { ...node.row };
      for (const [field, child] of node.children) {
        this.remaining.bytes -= Buffer.byteLength(field) + 8;
        if (this.remaining.bytes < 0) break;
        if (Array.isArray(child)) {
          row[field] = this.expand(child);
        } else {
          const value = child && this.materialize(child);
          // Hide orphaned links too. The foreign key can itself be private.
          if (!value) return;
          row[field] = value;
        }
      }
      if (this.remaining.bytes < 0) {
        throw new Error("Validation error. Populate size limit exceeded");
      }
      return row;
    } finally {
      this.path.delete(node);
    }
  }
}
