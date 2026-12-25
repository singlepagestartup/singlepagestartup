import { createHash } from "node:crypto";
import {
  and,
  eq,
  getTableColumns,
  getTableUniqueName,
  inArray,
} from "drizzle-orm";
import type { PgTable, PgTableWithColumns } from "drizzle-orm/pg-core";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { importedRecords } from "@sps/providers-db/schema";
import { snapshotScope } from "../../seeder/snapshot";
import type {
  ISeedResult,
  IRepositoryConfiguration,
} from "../../configuration";
import { recordEndpoints } from "./visibility";

type Row = Record<string, any>;
type Db = PostgresJsDatabase<any>;
interface ITransfer {
  db: Db;
  table: PgTableWithColumns<any>;
  config: IRepositoryConfiguration;
  rows: Row[];
  seeds: ISeedResult[];
  before: (action: "delete" | "restore", row: Row) => Promise<void>;
  prepare: (row: Row, seeds: ISeedResult[]) => Promise<Row>;
}

function fingerprint(value: Row) {
  const serialized = JSON.stringify(value, (_key, v) => {
    if (v !== null && typeof v === "object" && !Array.isArray(v)) {
      return Object.fromEntries(
        Object.keys(v)
          .sort()
          .map((key) => [key, v[key]]),
      );
    }
    return v;
  });
  return createHash("sha256").update(serialized).digest("hex");
}

function version(value: unknown) {
  const time = typeof value === "string" ? Date.parse(value) : NaN;
  if (!Number.isFinite(time)) {
    throw new Error("Validation error. Snapshot version is missing or invalid");
  }
  return new Date(time);
}

// Enabled endpoints normally resolve from the preceding model batch. Load
// any installation-local participants together, including disabled models.
async function preloadEndpoints(db: Db, table: PgTable, sourceIds: string[]) {
  const scope = snapshotScope.getStore();
  if (!scope || scope.mode !== "seed") {
    throw new Error("Configuration error. No import in progress");
  }
  const resource = getTableUniqueName(table);
  const prefix = resource + ":";
  const pending = [
    ...new Set(sourceIds.filter((id) => !scope.ids.has(prefix + id))),
  ].sort();
  const column = getTableColumns(table).id;
  const batchSize = 1000;
  for (let start = 0; start < pending.length; start += batchSize) {
    const batch = pending.slice(start, start + batchSize);
    const bindings = await db
      .select({
        sourceId: importedRecords.sourceId,
        localId: importedRecords.localId,
      })
      .from(importedRecords)
      .where(
        and(
          eq(importedRecords.source, scope.source),
          eq(importedRecords.resource, resource),
          inArray(importedRecords.sourceId, batch),
        ),
      );
    const mapped = new Map(bindings.map((row) => [row.sourceId, row.localId]));
    const rows = await db
      .select({ id: column })
      .from(table)
      .where(
        inArray(
          column,
          batch.map((id) => mapped.get(id) ?? id),
        ),
      )
      .orderBy(column)
      .for("key share");
    const present = new Set(rows.map((row) => String(row.id)));
    for (const id of batch) {
      const target = mapped.get(id) ?? id;
      if (present.has(target)) scope.ids.set(prefix + id, target);
    }
  }
  return scope.ids;
}

export async function resolveSnapshotId(
  db: Db,
  table: PgTable,
  sourceId: string,
) {
  const key = getTableUniqueName(table) + ":" + sourceId;
  const cached = snapshotScope.getStore()?.ids.get(key);
  if (cached) return cached;
  const ids = await preloadEndpoints(db, table, [sourceId]);
  return ids.get(key);
}

// Legacy public JSON has no installation identifier. Never recreate a
// hidden local target from an older public slug after an ID remap.
export async function hiddenSourceIds(db: Db, table: PgTable, hidden: Row[]) {
  const ids = new Set(hidden.map((row) => row.id));
  const result = new Map<string, string>();
  if (!ids.size) return result;
  const bindings = await db
    .select({
      sourceId: importedRecords.sourceId,
      localId: importedRecords.localId,
    })
    .from(importedRecords)
    .where(eq(importedRecords.resource, getTableUniqueName(table)));
  for (const { sourceId, localId } of bindings) {
    if (!ids.has(localId)) continue;
    if (result.has(sourceId) && result.get(sourceId) !== localId) {
      throw new Error(
        "Conflict error. Ambiguous import identity in public data",
      );
    }
    result.set(sourceId, localId);
  }
  return result;
}

function decode(table: PgTable, input: Row) {
  const row: Row = {};
  for (const [key, column] of Object.entries(getTableColumns(table))) {
    if (!Object.hasOwn(input, key) || column.generated) {
      continue;
    }
    const value = input[key];
    row[key] =
      value !== null && column.dataType === "date" ? version(value) : value;
  }
  return row;
}

/** Never infer deletion from a missing row. Only a complete, verified snapshot
 * may write the lifecycle columns, and never through a public insert schema. */
export async function transferRecords({
  db,
  table,
  config,
  rows,
  seeds,
  prepare,
  before,
}: ITransfer) {
  const scope = snapshotScope.getStore()!;
  const resource = getTableUniqueName(table);
  const source = scope.source;
  const result: ISeedResult["seeds"] = [];
  if (!rows.length) {
    return result;
  }
  const bindings = await db
    .select()
    .from(importedRecords)
    .where(
      and(
        eq(importedRecords.source, source),
        eq(importedRecords.resource, resource),
      ),
    )
    .for("update");
  const bySource = new Map(bindings.map((item) => [item.sourceId, item]));
  const byLocal = new Map(
    bindings.map((item) => [item.localId, item.sourceId]),
  );
  const current: Row[] = await db
    .select()
    .from(table)
    .orderBy(table.id)
    .for("update");
  const byId = new Map(current.map((row) => [row.id, row]));
  const columns = getTableColumns(table);
  const keys = recordEndpoints(table).map((endpoint) => ({
    endpoint,
    key: Object.keys(columns).find(
      (key) => columns[key].name === endpoint.column.name,
    )!,
  }));
  for (const { endpoint, key } of keys) {
    const selector = endpoint.discriminator;
    const ids = rows
      .filter(
        (row) =>
          row[key] != null &&
          (!selector || row[selector.key] === selector.value),
      )
      .map((row) => row[key]);
    if (ids.length) await preloadEndpoints(db, endpoint.table, ids);
  }
  const filters = config.seed.filters ?? [];
  const byKey = new Map<string, Row[]>();
  if (filters.length)
    for (const row of current) {
      const key = JSON.stringify(filters.map((part) => row[part.column]));
      const candidates = byKey.get(key) ?? [];
      candidates.push(row);
      byKey.set(key, candidates);
    }
  for (const dump of rows) {
    const sourceId = dump.id;
    const binding = bySource.get(sourceId);
    const incoming = await prepare({ ...dump }, seeds);
    const updatedAt = version(incoming.updatedAt);
    const hash = fingerprint(
      Object.fromEntries(
        Object.entries(dump).filter(([key]) => Object.hasOwn(columns, key)),
      ),
    );
    const values = decode(table, incoming);
    for (const { endpoint, key } of keys) {
      const selector = endpoint.discriminator;
      if (selector && values[selector.key] !== selector.value) continue;
      if (values[key] == null) {
        continue;
      }
      const local = await resolveSnapshotId(db, endpoint.table, values[key]);
      if (!local) {
        throw new Error(
          "Conflict error. Missing endpoint " + resource + "." + key,
        );
      }
      values[key] = local;
    }
    let old = byId.get(binding?.localId ?? sourceId);
    if (binding && !old) {
      throw new Error("Conflict error. Missing local record for " + resource);
    }
    if (!old) {
      const match =
        config.seed.filters?.map((filter) => ({
          column: filter.column,
          value: keys.some((key) => key.key === filter.column)
            ? values[filter.column]
            : filter.value({ seeds, entity: { dump: incoming, db: current } }),
        })) ?? [];
      if (
        !match.length ||
        match.some((part) => part.value == null || part.value === "")
      ) {
        throw new Error(
          "Conflict error. Incomplete import key for " + resource,
        );
      }
      const matches =
        byKey.get(JSON.stringify(match.map((part) => part.value))) ?? [];
      if (
        matches.length > 1 ||
        (matches.length &&
          (incoming.deletedAt !== null || matches[0].deletedAt !== null))
      ) {
        throw new Error(
          "Conflict error. Confirm a unique local identity before import for " +
            resource,
        );
      }
      old = matches[0];
    }
    const localId = old?.id ?? sourceId;
    if (byLocal.has(localId) && byLocal.get(localId) !== sourceId) {
      throw new Error(
        "Conflict error. Local ID already mapped for " + resource,
      );
    }
    const localTime = old?.updatedAt
      ? new Date(old.updatedAt).getTime()
      : -Infinity;
    const time = updatedAt.getTime();
    const seen = binding?.version.getTime() ?? -Infinity;
    if (time === seen && hash !== binding?.fingerprint) {
      throw new Error(
        "Conflict error. Divergent snapshot version for " + resource,
      );
    }
    let saved = old;
    if (time > seen) {
      if (
        old &&
        localTime > seen &&
        localTime > time &&
        Boolean(old.deletedAt) !== Boolean(values.deletedAt)
      ) {
        throw new Error(
          "Conflict error. Local deletion state changed for " + resource,
        );
      }
      if (
        old &&
        localTime === time &&
        fingerprint({ ...old, id: localId }) !==
          fingerprint({ ...values, id: localId })
      ) {
        throw new Error(
          "Conflict error. Divergent local version for " + resource,
        );
      }
      if (!old) {
        [saved] = await db.insert(table).values(values).returning();
      } else if (time > localTime) {
        if (Boolean(old.deletedAt) !== Boolean(values.deletedAt)) {
          await before(values.deletedAt ? "delete" : "restore", old);
        }
        delete values.id;
        [saved] = await db
          .update(table)
          .set(values)
          .where(eq(table.id, localId))
          .returning();
      }
      await db
        .insert(importedRecords)
        .values({
          source,
          resource,
          sourceId,
          localId,
          version: updatedAt,
          fingerprint: hash,
        })
        .onConflictDoUpdate({
          target: [
            importedRecords.source,
            importedRecords.resource,
            importedRecords.sourceId,
          ],
          set: { version: updatedAt, fingerprint: hash },
        });
    }
    if (!saved) {
      throw new Error("Conflict error. Import did not persist " + resource);
    }
    byLocal.set(localId, sourceId);
    byId.set(localId, saved);
    scope.ids.set(resource + ":" + sourceId, localId);
    result.push({ dump, new: saved, old });
  }
  return result;
}
