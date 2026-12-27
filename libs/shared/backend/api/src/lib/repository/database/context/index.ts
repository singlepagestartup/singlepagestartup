import type { Subquery } from "drizzle-orm";
import type { ReadQueries, IReadProjection } from "../../interface";
import { getDrizzle } from "@sps/shared-backend-database-config";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { Context } from "hono";
import { AsyncLocalStorage } from "node:async_hooks";
import { createHash } from "node:crypto";
import { getTableColumns, sql, type SQL } from "drizzle-orm";
import {
  getTableConfig,
  type PgColumn,
  type PgTable,
} from "drizzle-orm/pg-core";
import {
  CONSISTENCY_COLLECTION_SHARDS,
  CONSISTENCY_MAX_DEPENDENCIES,
  API_SERVICE_URL,
  RBAC_PUBLIC_CONTEXT_KEY,
  createMemoryCache,
  observeConsistencyResponses,
  observeMemoryCache,
  invalidateMemoryCacheEntries,
} from "@sps/shared-utils";
import { ConsistencyStore } from "@sps/providers-db/consistency";
import type { IFilterGroups } from "../../../query-builder/filters";

export interface IConsistencyReadContext {
  onSnapshotRead?: (hit: boolean) => void;
  /** Skip publishing a snapshot when delivery overtook this request. */
  isCurrent?: () => boolean;
  /** The handler approved a guest metadata projection after filtering. */
  publicMetadata?: boolean;
  /** Validated identity tag supplied by the server reader. */
  queryTag?: string;
  dependencies: Map<string, string>;
  resources: Set<string>;
  collections?: Map<string, string>;
  complete: boolean;
  database?: any;
  rollbackEffects?: Array<() => Promise<void>>;
  commitEffects?: Array<() => Promise<void>>;
  isCovered: (resource: string) => Promise<boolean>;
}

export const consistencyContext =
  new AsyncLocalStorage<IConsistencyReadContext>();

export function isGuestRequest(c: Context) {
  return (
    !c.req.raw.headers.has("Authorization") &&
    !c.req.raw.headers.has("Cookie") &&
    !c.req.raw.headers.has("X-RBAC-SECRET-KEY")
  );
}

export function publicReadAuthorized(c: Context) {
  return (
    c.get(RBAC_PUBLIC_CONTEXT_KEY) === true &&
    c.req.method === "GET" &&
    isGuestRequest(c)
  );
}

const memorySnapshot = Symbol("consistency.reads");
interface IMemorySnapshot {
  dependencies: [string, string][];
  collections: [string, string][];
  complete: boolean;
}
// A collection baseline has one entry per physical shard. Share immutable
// pairs between snapshots until the next generation of that shard is read.
const collectionVersions = new Map<string, [string, string]>();
function collectionVersion([key, version]: [string, string]): [string, string] {
  const current = collectionVersions.get(key);
  if (current?.[1] === version) return current;
  const pair: [string, string] = [key, version];
  collectionVersions.set(key, pair);
  return pair;
}

observeMemoryCache(({ type, metadata }) => {
  const context = consistencyContext.getStore();
  if (!context) return;
  if (type === "validate") {
    const snapshot = metadata.get(memorySnapshot) as
      IMemorySnapshot | undefined;
    if (!snapshot?.complete) return false;
    return new ConsistencyStore()
      .versions(snapshot.dependencies.map(([key]) => key))
      .then((versions) =>
        snapshot.dependencies.every(([key, v]) => versions[key] === v),
      )
      .catch(() => false);
  }
  if (type === "set")
    metadata.set(memorySnapshot, {
      dependencies: [...context.dependencies],
      collections: Array.from(context.collections || [], collectionVersion),
      complete: context.complete,
    } satisfies IMemorySnapshot);
  else {
    const snapshot = metadata.get(memorySnapshot) as
      IMemorySnapshot | undefined;
    if (!snapshot) {
      context.complete = false;
      return;
    }
    inheritRead(context, snapshot);
  }
  return undefined;
});

function inheritRead(
  context: IConsistencyReadContext,
  snapshot: IMemorySnapshot,
) {
  if (!snapshot.complete) {
    context.complete = false;
  }
  context.collections ||= new Map();
  for (const [key, version] of snapshot.collections || []) {
    const previous = context.collections.get(key);
    if (previous === undefined || BigInt(previous) > BigInt(version)) {
      context.collections.set(key, version);
    }
  }
  for (const [key, version] of snapshot.dependencies) {
    const previous = context.dependencies.get(key);
    if (previous === undefined || BigInt(previous) > BigInt(version)) {
      context.dependencies.set(key, version);
    }
    context.resources.add(key.split("|")[0]);
  }
}

const readSnapshots = new WeakSet<object>();

interface ISnapshotEntry<T> {
  epoch: string;
  versions: Record<string, string>;
  value: T;
}

/** Reuse only tracked, deterministic service reads in a read-only snapshot.
 * The journal evicts entries eagerly. PostgreSQL also checks every hit so
 * another replica's commit takes effect before journal delivery.
 */
export function createSnapshotCache<T>(options: {
  ttlMs: number;
  maxSize: number;
}) {
  const cache = createMemoryCache(options);
  return async (key: string, load: () => Promise<T>): Promise<T> => {
    const parent = consistencyContext.getStore();
    if (
      !parent?.complete ||
      !readSnapshots.has(parent.database) ||
      options.ttlMs <= 0 ||
      options.maxSize <= 0 ||
      key.length > 2048
    ) {
      return load();
    }
    const entry = cache.peek<ISnapshotEntry<T>>(key);
    const [state] = await parent.database.execute(sql`
      SELECT value AS epoch, NOT EXISTS (
        SELECT 1 FROM jsonb_each_text(${JSON.stringify(entry?.versions ?? {})}::jsonb) AS expected(key, version)
        LEFT JOIN sps_consistency.generation AS current ON current.key = expected.key
        WHERE coalesce(current.version::text, '0') <> expected.version
      ) AS valid FROM sps_consistency.state WHERE id='epoch'
    `);
    if (!state?.epoch) {
      return load();
    }
    // A replacement may have arrived while validation was in flight.
    if (
      entry &&
      entry.epoch === state.epoch &&
      state.valid === true &&
      cache.peek(key) === entry &&
      cache.get(key) === entry
    ) {
      compactDependencies(parent);
      parent.onSnapshotRead?.(true);
      return structuredClone(entry.value);
    }

    parent.onSnapshotRead?.(false);
    // A route lookup must not inherit the previous caller's subject reads.
    const scope: IConsistencyReadContext = {
      ...parent,
      resources: new Set(),
      dependencies: new Map(),
      collections: new Map(),
    };
    try {
      return await consistencyContext.run(scope, async () => {
        const value = await load();
        if (
          scope.complete &&
          scope.dependencies.size &&
          value != null &&
          Buffer.byteLength(JSON.stringify(value)) <= 16384
        ) {
          cache.set<ISnapshotEntry<T>>(key, {
            epoch: state.epoch,
            versions: Object.fromEntries(scope.dependencies),
            value: structuredClone(value),
          });
        }
        return value;
      });
    } finally {
      inheritRead(parent, {
        complete: scope.complete,
        dependencies: [...scope.dependencies],
        collections: [...(scope.collections ?? [])],
      });
      compactDependencies(parent);
    }
  };
}

export function invalidateConsistencyMemory(keys?: string[]) {
  const changed = new Set(keys);
  invalidateMemoryCacheEntries((metadata) => {
    const snapshot = metadata.get(memorySnapshot) as
      IMemorySnapshot | undefined;
    return (
      !!snapshot &&
      (!keys ||
        !snapshot.complete ||
        snapshot.dependencies.some(([key]) => changed.has(key)))
    );
  });
}

observeConsistencyResponses(async ({ url, metadata }) => {
  const context = consistencyContext.getStore();
  if (
    !context ||
    !url ||
    !API_SERVICE_URL ||
    new URL(url).origin !== new URL(API_SERVICE_URL).origin
  )
    return;
  if (!metadata) {
    context.complete = false;
    return;
  }
  let descriptor:
    | {
        dependencies: Record<string, string>;
        collections: Record<string, string>;
      }
    | undefined;
  try {
    descriptor = await new ConsistencyStore().readDependencies(metadata.ref);
  } catch {
    context.complete = false;
    return;
  }
  if (!descriptor) {
    context.complete = false;
    return;
  }
  for (const [key, version] of Object.entries(descriptor.dependencies)) {
    const previous = context.dependencies.get(key);
    if (previous === undefined || BigInt(previous) > BigInt(version))
      context.dependencies.set(key, version);
    context.resources.add(key.split("|")[0]);
  }
  context.collections ||= new Map();
  for (const [key, version] of Object.entries(descriptor.collections)) {
    const previous = context.collections.get(key);
    if (previous === undefined || BigInt(previous) > BigInt(version))
      context.collections.set(key, version);
  }
  compactDependencies(context);
});
export const resourceIdentity = (table: PgTable) => {
  const config = getTableConfig(table);
  return `${config.schema || "public"}.${config.name}`;
};
export const collectionDependencyKeys = (resource: string) =>
  Array.from(
    { length: CONSISTENCY_COLLECTION_SHARDS },
    (_, i) => `${resource}|*|${i}`,
  );
export const scopeDependencyKey = (
  resource: string,
  column: string,
  value: string,
) =>
  `${resource}|${column}|${createHash("sha256").update(value).digest("hex")}`;

interface IEqualityCandidate {
  column: string;
  method: string;
  value: unknown;
}

// Trust the deployed trigger, not just the index declared by the current app.
// Older installations have only the UUID argument and retain collection scopes.
const textIndexes = new WeakMap<PgTable, Promise<string[][]>>();
function capturedTextIndexes(table: PgTable, database: any) {
  let pending = textIndexes.get(table);
  if (!pending) {
    pending = (async () => {
      if (
        !getTableConfig(table).indexes.some(
          ({ config }) => config.unique && config.columns.length > 1,
        )
      )
        return [];
      const [row] = await database.execute(sql`
        SELECT tgargs FROM pg_trigger WHERE tgrelid=to_regclass(${resourceIdentity(table)})
          AND tgname='sps_consistency_rows' AND tgenabled IN ('O','A')
          AND tgtype=29 AND tgnargs=2 AND tgfoid=to_regprocedure('sps_consistency.capture()')
      `);
      if (!row) return [];
      const indexes: unknown = JSON.parse(
        row.tgargs.toString("utf8").split("\0")[1],
      );
      return Array.isArray(indexes) &&
        indexes.every(
          (fields) =>
            Array.isArray(fields) &&
            fields.length > 1 &&
            fields.every((name) => typeof name === "string"),
        )
        ? indexes
        : [];
    })().catch(() => []);
    textIndexes.set(table, pending);
  }
  return pending;
}

export function readDependencyKeys(
  table: PgTable,
  filters?: IFilterGroups<IEqualityCandidate>,
  indexes: string[][] = [],
) {
  const resource = resourceIdentity(table);
  if (
    filters?.and?.some(
      (filter) =>
        filter.method === "inArray" &&
        Array.isArray(filter.value) &&
        filter.value.length === 0,
    )
  )
    return [];
  const columns = getTableColumns(table);
  const candidates: string[][] = [];
  if (indexes.length) {
    const equal = new Map<string, string>();
    for (const { column, method, value } of filters?.and || []) {
      const field = columns[column];
      if (
        field?.columnType === "PgText" &&
        method === "eq" &&
        typeof value === "string"
      )
        equal.set(field.name, value);
    }
    for (const fields of indexes) {
      if (fields.every((field) => equal.has(field))) {
        // Same NUL-separated name/value bytes as sps_consistency.capture().
        const tuple = fields.flatMap((field) => [field, equal.get(field)!]);
        candidates.push([scopeDependencyKey(resource, "=", tuple.join("\0"))]);
      }
    }
  }
  function dependencyKeys(filter: IEqualityCandidate) {
    const column = columns[filter.column];
    if (
      !column ||
      column.columnType !== "PgUUID" ||
      !["eq", "inArray"].includes(filter.method)
    ) {
      return;
    }
    const raw =
      filter.method === "eq"
        ? [filter.value]
        : Array.isArray(filter.value)
          ? filter.value
          : Object.values(filter.value || {});
    if (!raw.length || !raw.every((v) => typeof v === "string")) {
      return;
    }
    const values = raw.map((value) => {
      const hex = String(value).toLowerCase().replace(/[{}-]/g, "");
      return /^[a-f0-9]{32}$/.test(hex)
        ? `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
        : undefined;
    });
    if (values.some((value) => value === undefined)) {
      return;
    }
    return values.map((value) =>
      scopeDependencyKey(resource, column.name, value!),
    );
  }
  for (const filter of filters?.and || []) {
    const keys = dependencyKeys(filter);
    if (keys) {
      candidates.push(keys);
    }
  }
  if (filters?.or?.length) {
    const branches = filters.or.map(dependencyKeys);
    // A row can come from any branch, so an OR scope must track every branch.
    if (branches.every((branch) => branch !== undefined)) {
      candidates.push([...new Set(branches.flat())]);
    }
  }
  const scope = candidates.sort((a, b) => a.length - b.length)[0];
  return [
    ...new Set([
      `${resource}|reset`,
      ...(scope?.length && scope.length < CONSISTENCY_MAX_DEPENDENCIES
        ? scope
        : collectionDependencyKeys(resource)),
    ]),
  ];
}

/** Call before SQL, including queries returning no rows. No business graph. */
export async function trackRepositoryRead(
  table: PgTable,
  database: any,
  filters?: Parameters<typeof readDependencyKeys>[1],
) {
  const context = consistencyContext.getStore();
  if (!context) {
    return;
  }
  await trackTableRead(table, database, context, filters);
}

/** After tracking a link scope, register all candidate endpoints before
 * filtering the join. A hidden endpoint can return without a link change. */
export async function trackLinkedProjection(
  database: ReadQueries,
  source: Subquery,
  key: PgColumn,
  where: SQL | undefined,
  target: Pick<IReadProjection<unknown>, "track">,
) {
  if (!consistencyContext.getStore()?.complete) return;
  const ids = await database
    .selectDistinct({ id: key })
    .from(source)
    .where(where)
    .limit(CONSISTENCY_MAX_DEPENDENCIES);
  await target.track(
    ids.length === CONSISTENCY_MAX_DEPENDENCIES
      ? undefined
      : {
          and: [
            {
              column: "id",
              method: "inArray",
              value: ids.map(({ id }) => String(id)),
            },
          ],
        },
  );
}

export async function trackLinkedIds(
  database: PostgresJsDatabase<any>,
  source: PgTable,
  key: PgColumn,
  where: SQL | undefined,
  target: PgTable,
) {
  if (!consistencyContext.getStore()?.complete) return;
  const ids = await database
    .selectDistinct({ id: key })
    .from(source)
    .where(where)
    .limit(CONSISTENCY_MAX_DEPENDENCIES);
  await trackRepositoryRead(
    target,
    database,
    ids.length === CONSISTENCY_MAX_DEPENDENCIES
      ? undefined
      : {
          and: [
            {
              column: "id",
              method: "inArray",
              value: ids.map(({ id }) => String(id)),
            },
          ],
        },
  );
}

async function trackTableRead(
  table: PgTable,
  database: any,
  context: IConsistencyReadContext,
  filters?: Parameters<typeof readDependencyKeys>[1],
) {
  const indexes =
    filters?.and && filters.and.length > 1
      ? await capturedTextIndexes(table, database)
      : [];
  const keys = readDependencyKeys(table, filters, indexes);
  if (!keys.length) return;
  const resource = resourceIdentity(table);
  context.resources.add(resource);
  if (!(await context.isCovered(resource))) {
    context.complete = false;
    return;
  }
  context.collections ||= new Map();
  const baseline = collectionDependencyKeys(resource);
  const first = !context.collections.has(baseline[0]);
  const missing = [
    ...new Set([
      ...keys.filter((key) => !context.dependencies.has(key)),
      ...(first ? baseline : []),
    ]),
  ];
  if (!missing.length) return;
  // Use this repository's transaction/snapshot, not a separate pooled read.
  let rows: any;
  try {
    rows = await database.execute(
      sql`SELECT key,version::text AS version FROM sps_consistency.generation WHERE key=ANY(${sql.param(missing)}::text[])`,
    );
  } catch {
    context.complete = false;
    return;
  }
  for (const key of missing) {
    const version = String(
      rows.find((row: any) => row.key === key)?.version || "0",
    );
    if (baseline.includes(key) && first) context.collections.set(key, version);
    if (keys.includes(key)) context.dependencies.set(key, version);
  }
  compactDependencies(context);
}

/** Collapse only to the collection snapshot observed before the first read. */
export function compactDependencies(context: IConsistencyReadContext) {
  if (context.dependencies.size <= CONSISTENCY_MAX_DEPENDENCIES) return;
  const resources = [...context.resources].sort(
    (a, b) =>
      [...context.dependencies.keys()].filter((k) => k.startsWith(b + "|"))
        .length -
      [...context.dependencies.keys()].filter((k) => k.startsWith(a + "|"))
        .length,
  );
  for (const resource of resources) {
    const fallback = collectionDependencyKeys(resource);
    const current = [...context.dependencies.keys()].filter(
      (key) => key.startsWith(resource + "|") && !key.endsWith("|reset"),
    );
    if (
      current.length <= fallback.length ||
      !fallback.every((key) => context.collections?.has(key))
    )
      continue;
    current.forEach((key) => context.dependencies.delete(key));
    fallback.forEach((key) =>
      context.dependencies.set(key, context.collections!.get(key)!),
    );
    if (context.dependencies.size <= CONSISTENCY_MAX_DEPENDENCIES) return;
  }
  context.complete = false; // More than the bounded number of distinct resources.
}

async function undoEffects(
  effects: Array<() => Promise<void>>,
  cause: unknown,
) {
  const failures: unknown[] = [];
  for (const undo of effects.reverse()) {
    try {
      await undo();
    } catch (error) {
      failures.push(error);
    }
  }
  if (failures.length) {
    throw new AggregateError(
      [cause, ...failures],
      "Transaction rollback cleanup failed",
    );
  }
}

export async function withConsistencyDatabase<T>(
  database: any,
  operation: () => Promise<T>,
  managedEffects?: Array<() => Promise<void>>,
  commitEffects?: Array<() => Promise<void>>,
): Promise<T> {
  const previous = consistencyContext.getStore();
  if (previous?.database === database) {
    return operation();
  }
  if (previous) {
    previous.collections ??= new Map();
  }
  const scope: IConsistencyReadContext = {
    ...(previous ?? {
      dependencies: new Map(),
      resources: new Set(),
      complete: true,
      isCovered: async () => false,
    }),
    database,
    rollbackEffects: managedEffects ?? [],
    commitEffects,
  };
  try {
    return await consistencyContext.run(scope, operation);
  } catch (error) {
    if (!managedEffects) {
      await undoEffects(scope.rollbackEffects!, error);
    }
    throw error;
  } finally {
    if (previous && !scope.complete) {
      previous.complete = false;
    }
  }
}

/** Keep non-database side effects with the transaction or savepoint that created them. */
export async function withConsistencyTransaction<T>(
  database: ReturnType<typeof getDrizzle>,
  operation: () => Promise<T>,
): Promise<T> {
  const previous = consistencyContext.getStore();
  const effects: Array<() => Promise<void>> = [];
  const commitEffects: Array<() => Promise<void>> = [];
  let value: T;
  try {
    value = await database.transaction((tx) =>
      withConsistencyDatabase(tx, operation, effects, commitEffects),
    );
  } catch (error) {
    await undoEffects(effects, error);
    throw error;
  }
  if (previous?.database === database) {
    previous.rollbackEffects?.push(...effects);
    previous.commitEffects?.push(...commitEffects);
  } else {
    for (const effect of commitEffects) {
      await effect();
    }
  }
  return value;
}

export function withConsistencySnapshot<T>(
  operation: () => Promise<T>,
): Promise<T> {
  if (consistencyContext.getStore()?.database) return operation();
  return getDrizzle({}).transaction(
    async (tx) => {
      readSnapshots.add(tx);
      try {
        return await withConsistencyDatabase(tx, operation);
      } finally {
        readSnapshots.delete(tx);
      }
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}
