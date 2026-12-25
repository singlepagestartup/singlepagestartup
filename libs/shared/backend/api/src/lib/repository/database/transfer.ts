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
import { seedScope } from "../../seeder/seed-records";
import { UUID_VALUE_REGEX } from "@sps/shared-utils";
import type {
  ISeedResult,
  IRepositoryConfiguration,
} from "../../configuration";
import { recordEndpoints } from "./visibility";

const source = "repository";
type Row = Record<string, any>;
type Db = PostgresJsDatabase<any>;
interface ITransfer {
  validate?: (row: Row) => Promise<void>;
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
    throw new Error("Validation error. JSON version is missing or invalid");
  }
  return new Date(time);
}

// Enabled endpoints normally resolve from the preceding model batch. Load
// any installation-local participants together, including disabled models.
async function preloadEndpoints(db: Db, table: PgTable, sourceIds: string[]) {
  const scope = seedScope.getStore();
  if (!scope) {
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
          eq(importedRecords.source, source),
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

export async function resolveSeedId(db: Db, table: PgTable, sourceId: string) {
  const key = getTableUniqueName(table) + ":" + sourceId;
  const cached = seedScope.getStore()?.ids.get(key);
  if (cached) return cached;
  const ids = await preloadEndpoints(db, table, [sourceId]);
  return ids.get(key);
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

/** A missing JSON row never deletes a recipient's record. */
export async function transferRecords({
  db,
  table,
  config,
  rows,
  seeds,
  prepare,
  before,
  validate,
}: ITransfer) {
  const scope = seedScope.getStore()!;
  const resource = getTableUniqueName(table);
  const result: ISeedResult["seeds"] = [];
  if (!rows.length) {
    return result;
  }
  if (
    new Set(rows.map((row) => row.id)).size !== rows.length ||
    rows.some(
      (row) => typeof row.id !== "string" || !UUID_VALUE_REGEX.test(row.id),
    )
  ) {
    throw new Error(
      "Validation error. Invalid or duplicate JSON IDs for " + resource,
    );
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
  // Configured transformers cover project-specific references and individual
  // repository calls with previously imported seed results.
  for (const row of rows) {
    for (const { field, transform } of config.seed.transformers ?? []) {
      const target = keys.find(({ key }) => key === field)?.endpoint;
      if (!target || row[field] == null) continue;
      const key = getTableUniqueName(target.table) + ":" + row[field];
      if (
        scope.ids.has(key) ||
        !seeds.some((result) =>
          result.seeds.some((entry) => entry.dump.id === row[field]),
        )
      )
        continue;
      const local = transform({ seeds, entity: { dump: row } });
      if (local && local !== row[field]) scope.ids.set(key, local);
    }
  }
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
    for (const { field, transform } of config.seed.transformers ?? []) {
      if (keys.some((key) => key.key === field)) continue;
      const local = transform({ seeds, entity: { dump } });
      if (local != null) incoming[field] = local;
    }
    const updatedAt = version(incoming.updatedAt);
    const lifecycle = Object.hasOwn(dump, "deletedAt");
    const hash = fingerprint(
      Object.fromEntries(
        Object.entries({ deletedAt: null, ...dump }).filter(([key]) =>
          Object.hasOwn(columns, key),
        ),
      ),
    );
    const values = decode(table, incoming);
    for (const { endpoint, key } of keys) {
      const selector = endpoint.discriminator;
      if (selector && values[selector.key] !== selector.value) continue;
      if (values[key] == null) {
        continue;
      }
      const local = await resolveSeedId(db, endpoint.table, values[key]);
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
          lifecycle &&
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
    // JSON written before deletedAt existed is an ordinary content edit.
    // It may map an ID, but can never reopen a deleted local record.
    if (!lifecycle && old?.deletedAt) {
      scope.ids.set(resource + ":" + sourceId, localId);
      result.push({ dump, new: old, old });
      continue;
    }
    const sameLocalVersion =
      old &&
      localTime === time &&
      fingerprint(old) === fingerprint({ ...values, id: localId });
    if (time === seen && hash !== binding?.fingerprint && !sameLocalVersion) {
      throw new Error("Conflict error. Divergent JSON version for " + resource);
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
      if (old && lifecycle && localTime === time && !sameLocalVersion) {
        throw new Error(
          "Conflict error. Divergent local version for " + resource,
        );
      }
      if ((!old || time > localTime) && !values.deletedAt) {
        await validate?.({ ...old, ...values, id: localId });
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
