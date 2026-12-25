import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import { getTableColumns, getTableUniqueName } from "drizzle-orm";
import type { PgTable, PgTableWithColumns } from "drizzle-orm/pg-core";
import { parentAppAssembly, type IAppAssembly } from "../app/bootstrap";
import type { ICascadeConfiguration } from "../configuration";
import {
  CascadeRepository,
  type IReference,
  type Membership,
} from "../repository/database/cascade";
import { withConsistencyTransaction } from "../repository/database/context";
import { recordRouteFor } from "../repository/database/record-access";
import { recordEndpoints } from "../repository/database/visibility";
import type { Database } from "../repository/database";
import type { IRepository, IRestoreRecord } from "../repository/interface";
import type { IService } from "./interface";

type Table = PgTableWithColumns<any>;
type Participant = Pick<
  IService<Record<string, unknown>>,
  "delete" | "restore"
>;
interface IResource {
  table: Table;
  service: Participant;
  policy?: ICascadeConfiguration;
}
interface IEdge extends IResource {
  policy: ICascadeConfiguration;
  target: PgTable;
}
interface IRoot {
  id: string;
  route?: string;
}
interface IStep extends IResource {
  id: string;
  before: string[];
}

const rootScope = new AsyncLocalStorage<IRoot>();
const restoring = new AsyncLocalStorage<Membership>();

export function currentCascadeRoot() {
  return rootScope.getStore();
}

function registry() {
  return new Map<PgTable, IResource>();
}

/** Resolve through the current DI assembly. Never retain a request's scoped
 * repository in a process-wide registry or import domain services from shared. */
export function registerCascadeService(
  assembly: IAppAssembly,
  service: Participant,
  repository: IRepository,
) {
  const config = repository?.configuration?.repository;
  if (config?.Table) {
    assembly.getOrCreate(registry).set(config.Table, {
      table: config.Table,
      service,
      policy: config.cascade,
    });
  }
}

function resources(assembly: IAppAssembly) {
  const all = new Map<PgTable, IResource>();
  let current: IAppAssembly | undefined = assembly;
  while (current) {
    for (const [table, resource] of current.getOrCreate(registry)) {
      if (!all.has(table)) {
        all.set(table, resource);
      }
    }
    current = current[parentAppAssembly];
  }
  return all;
}

class Graph {
  readonly edges = new Map<PgTable, IEdge[]>();
  readonly references = new Map<PgTable, IReference[]>();
  readonly byName = new Map<string, IResource>();
  readonly tables: Map<PgTable, IResource>;

  constructor(assembly: IAppAssembly) {
    this.tables = resources(assembly);
    for (const resource of this.tables.values()) {
      const { table, policy } = resource;
      this.byName.set(getTableUniqueName(table), resource);
      const columns = getTableColumns(table);
      const ends = recordEndpoints(table);
      const enabled = policy && policy.mode !== "off";
      if (enabled) {
        const owner = ends.find((e) => e.column === columns[policy.owner]);
        const children = ends.filter((e) => e.column === columns[policy.child]);
        const fields = Object.keys(columns).filter((k) =>
          ends.some((e) => e.column === columns[k]),
        );
        if (
          !owner ||
          owner.discriminator ||
          children.length !== 1 ||
          (policy.childVariants &&
            (!policy.childVariants.length ||
              !getTableColumns(children[0].table).variant)) ||
          fields.length !== 2 ||
          fields[0] !== policy.owner ||
          fields[1] !== policy.child ||
          (policy.variants && (!policy.variants.length || !columns.variant))
        ) {
          throw new Error(
            "Configuration error. Invalid left-to-right cascade for " +
              getTableUniqueName(table),
          );
        }
        // Authorship and similar metadata do not own either endpoint.
        if (policy.mode === "reference") continue;
        const outgoing = this.edges.get(owner.table) ?? [];
        outgoing.push({ ...resource, policy, target: children[0].table });
        this.edges.set(owner.table, outgoing);
      }
      for (const end of ends) {
        if (enabled && end.column === columns[policy.owner]) {
          continue;
        }
        const incoming = this.references.get(end.table) ?? [];
        incoming.push({
          table,
          column: end.column,
          discriminator: end.discriminator,
        });
        this.references.set(end.table, incoming);
      }
    }
  }
}

export function supportsCascade(
  assembly: IAppAssembly,
  repository: IRepository,
) {
  const table = repository.configuration?.repository?.Table;
  return !!table && new Graph(assembly).edges.has(table);
}

function key(table: PgTable, id: string) {
  return getTableUniqueName(table) + ":" + id;
}

/** Plan and lock the complete branch while all its endpoints are still visible.
 * Detach placements before their contents, so access hooks can inspect them.
 * Restore uses exactly the opposite order, with the root first. */
class Removal {
  private readonly selected = new Map<string, IStep>();
  private readonly pending = new Map<string, IStep>();

  constructor(
    private readonly graph: Graph,
    private readonly store: CascadeRepository,
  ) {}

  private async select(step: IStep) {
    const { table, id } = step;
    const identity = key(table, id);
    if (this.selected.has(identity)) return;
    this.selected.set(identity, step);
    for (const edge of this.graph.edges.get(table) ?? []) {
      const { owner, child, mode, variants, childVariants } = edge.policy;
      for (const link of await this.store.placements(
        edge.table,
        owner,
        child,
        id,
        variants,
      )) {
        step.before.push(key(edge.table, link.id));
        await this.select({ ...edge, id: link.id, before: [] });
        if (mode === "link") continue;
        const target = this.graph.tables.get(edge.target);
        if (!target)
          throw new Error(
            "Configuration error. Cascade child service is missing",
          );
        const childKey = key(target.table, link.childId);
        step.before.push(childKey);
        if (this.selected.has(childKey)) continue;
        await this.store.lock(target.table, link.childId, childVariants);
        if (this.pending.has(childKey)) continue;
        const links = await this.store.incoming(
          link.childId,
          this.graph.references.get(target.table) ?? [],
        );
        this.pending.set(childKey, {
          ...target,
          id: link.childId,
          before: links.map((row) => key(row.table, row.id)),
        });
      }
    }
  }

  private async plan(root: IResource, id: string) {
    await this.store.lock(root.table, id);
    await this.select({ ...root, id, before: [] });
    // A message can belong to a chat and one of its threads. Only an
    // incoming link outside the final branch should preserve the message.
    let previousSize = 0;
    while (this.selected.size !== previousSize) {
      previousSize = this.selected.size;
      for (const [identity, child] of this.pending) {
        if (!child.before.every((link) => this.selected.has(link))) continue;
        this.pending.delete(identity);
        await this.select(child);
      }
    }
    const steps: IStep[] = [];
    const path = new Set<string>();
    const visit = (identity: string) => {
      if (path.has(identity)) throw new Error("Conflict error. Cyclic cascade");
      const step = this.selected.get(identity);
      if (!step) return;
      this.selected.delete(identity);
      path.add(identity);
      for (const dependency of step.before) visit(dependency);
      path.delete(identity);
      steps.push(step);
    };
    visit(key(root.table, id));
    return steps;
  }

  async detach(table: Table, id: string) {
    const root = this.graph.tables.get(table);
    if (!root || !this.graph.edges.has(table)) {
      throw new Error(
        "Conflict error. Cascade is not configured for this resource",
      );
    }
    const steps = await this.plan(root, id);
    const operation = randomUUID();
    const members: Membership[] = [];
    for (const step of steps.slice(0, -1)) {
      const saved = await step.service.delete({ id: step.id });
      if (!saved || !(saved.deletedAt instanceof Date)) {
        throw new Error("Conflict error. Cascade child was not removed");
      }
      members.push({
        resource: getTableUniqueName(step.table),
        localId: step.id,
        operation,
        position: steps.length - 1 - members.length,
        deletedAt: saved.deletedAt,
      });
    }
    return members;
  }

  async execute<T extends Record<string, unknown>>(
    table: Table,
    id: string,
    remove: () => Promise<T>,
  ) {
    const members = await this.detach(table, id);
    const result = await remove();
    if (!result || !(result.deletedAt instanceof Date)) {
      throw new Error("Conflict error. Cascade owner was not removed");
    }
    if (members.length) {
      members.push({
        resource: getTableUniqueName(table),
        localId: id,
        operation: members[0].operation,
        position: 0,
        deletedAt: result.deletedAt,
      });
      await this.store.store(members);
    }
    return result;
  }
}

/** Replacing content retires only the previous children. The owner stays active. */
export async function replaceCascadeChildren(
  assembly: IAppAssembly,
  repository: IRepository,
  id: string,
) {
  const db = repository as Database<Table>;
  await withConsistencyTransaction(db.db, async () => {
    const operation = new Removal(
      new Graph(assembly),
      new CascadeRepository(db.db),
    );
    await operation.detach(db.Table, id);
  });
}

export function deleteCascade<T extends Record<string, unknown>>(
  assembly: IAppAssembly,
  repository: IRepository,
  id: string,
  remove: () => Promise<T>,
) {
  const db = repository as Database<Table>;
  const route = recordRouteFor(repository.configuration?.repository);
  return withConsistencyTransaction(db.db, () =>
    rootScope.run({ route, id }, () => {
      const operation = new Removal(
        new Graph(assembly),
        new CascadeRepository(db.db),
      );
      return operation.execute(db.Table, id, remove);
    }),
  );
}

/** An imported operation ID alone cannot authorize restoring other records.
 * Each member must still be reachable through the configured ownership edges. */
async function validateRestoration(
  graph: Graph,
  store: CascadeRepository,
  root: Membership,
  steps: Membership[],
) {
  const allowed = new Set([root.resource + ":" + root.localId]);
  const descendants = new Map<string, string[]>();
  const byTable = new Map<string, string[]>();
  const members = new Set(
    steps.map((step) => step.resource + ":" + step.localId),
  );
  for (const step of steps) {
    const ids = byTable.get(step.resource) ?? [];
    ids.push(step.localId);
    byTable.set(step.resource, ids);
  }
  for (const [owner, edges] of graph.edges) {
    for (const edge of edges) {
      const ids = byTable.get(getTableUniqueName(edge.table));
      if (!ids) continue;
      const policy = edge.policy;
      for (const row of await store.archivedLinks(
        edge.table,
        policy.owner,
        policy.child,
        ids,
        policy.variants,
      )) {
        const parent = key(owner, row.ownerId);
        const child = key(edge.target, row.childId);
        const next = descendants.get(parent) ?? [];
        next.push(key(edge.table, row.id));
        if (policy.mode === "owned" && members.has(child)) next.push(child);
        descendants.set(parent, next);
      }
    }
  }
  // An owner can itself be a relation. Visit each reachable placement once.
  for (const parent of allowed) {
    for (const child of descendants.get(parent) ?? []) allowed.add(child);
  }
  for (const step of steps) {
    if (!allowed.has(step.resource + ":" + step.localId)) {
      throw new Error("Conflict error. Record does not belong to this cascade");
    }
  }
}

export async function restoreCascade<T>(
  assembly: IAppAssembly,
  repository: IRepository,
  input: IRestoreRecord,
  restore: () => Promise<T>,
) {
  const db = repository as Database<Table>;
  if (!db.Table || !db.inTransaction || !resources(assembly).has(db.Table)) {
    return restore();
  }
  const current = restoring.getStore();
  if (
    current?.localId === input.id &&
    current.resource === getTableUniqueName(db.Table)
  ) {
    return restore();
  }
  return withConsistencyTransaction(db.db, async () => {
    const store = new CascadeRepository(db.db);
    const member = await store.member(db.Table, input.id);
    // Check access and the exact archived version before exposing membership.
    const result = await restore();
    if (!member || member.deletedAt.getTime() !== Date.parse(input.deletedAt)) {
      return result;
    }
    const steps = await store.members(member.operation);
    if (member.position !== 0) {
      if (steps.some((step) => step.position === 0)) {
        throw new Error(
          "Conflict error. Restore the owner of this deletion first",
        );
      }
      // A physically removed or excluded owner can no longer restore its tree.
      return result;
    }
    const graph = new Graph(assembly);
    await validateRestoration(graph, store, member, steps);
    for (const step of steps) {
      if (!step.position) {
        continue;
      }
      const resource = graph.byName.get(step.resource);
      if (!resource?.service.restore) {
        throw new Error(
          "Conflict error. Cascade restoration service is missing",
        );
      }
      await restoring.run(step, () =>
        resource.service.restore!({
          id: step.localId,
          deletedAt: step.deletedAt.toISOString(),
        }),
      );
    }
    await store.forget(member.operation);
    return result;
  });
}
