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
import { cascadeDeletions, importedRecords } from "@sps/providers-db/schema";
import { z } from "zod";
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

const cascadeMarker = z
  .strictObject({
    operation: z.string().regex(UUID_VALUE_REGEX),
    position: z.int32().nonnegative(),
  })
  .optional();

/** Match the exact deletion. Neither a shared timestamp nor a past batch is enough. */
export async function includeCascade(db: Db, table: PgTable, rows: Row[]) {
  if (!rows.some((row) => row.deletedAt)) return rows;
  const members = await db
    .select()
    .from(cascadeDeletions)
    .where(
      and(
        eq(cascadeDeletions.resource, getTableUniqueName(table)),
        rows.length === 1
          ? eq(cascadeDeletions.localId, rows[0].id)
          : undefined,
      ),
    );
  const byId = new Map(members.map((member) => [member.localId, member]));
  return rows.map((row) => {
    const member = byId.get(row.id);
    if (!member || row.deletedAt?.getTime() !== member.deletedAt.getTime()) {
      return row;
    }
    const { operation, position } = member;
    return { ...row, __cascade: { operation, position } };
  });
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
  // Release active-only unique keys before inserting replacements in this batch.
  // Directory order has no relationship to the order of lifecycle changes.
  rows.sort(
    (a, b) => Number(Boolean(b.deletedAt)) - Number(Boolean(a.deletedAt)),
  );
  for (const dump of rows) {
    const sourceId = dump.id;
    const binding = bySource.get(sourceId);
    const { __cascade, ...record } = dump;
    const marker = cascadeMarker.safeParse(__cascade);
    if (
      !marker.success ||
      (marker.data && (!columns.deletedAt || !record.deletedAt))
    ) {
      throw new Error("Validation error. Invalid JSON cascade for " + resource);
    }
    const incoming = await prepare(record, seeds);
    for (const { field, transform } of config.seed.transformers ?? []) {
      if (keys.some((key) => key.key === field)) continue;
      const local = transform({ seeds, entity: { dump } });
      if (local != null) incoming[field] = local;
    }
    const updatedAt = version(incoming.updatedAt);
    const lifecycle = Object.hasOwn(dump, "deletedAt");
    const hash = fingerprint(
      Object.fromEntries(
        Object.entries({ deletedAt: null, ...dump }).filter(
          ([key]) => key === "__cascade" || Object.hasOwn(columns, key),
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
    let sameLocalVersion = false;
    if (
      old &&
      localTime === time &&
      (time > seen || hash !== binding?.fingerprint)
    ) {
      const [local] = await includeCascade(db, table, [old]);
      sameLocalVersion =
        fingerprint(local) ===
        fingerprint({ ...values, id: localId, __cascade: marker.data });
    }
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
      if (!old || time > localTime) {
        // The trigger drops membership on restore or a new deletion. A newer
        // dump may also remove or replace it without changing deletedAt.
        if (
          old?.deletedAt &&
          old.deletedAt.getTime() === saved.deletedAt?.getTime()
        ) {
          await db
            .delete(cascadeDeletions)
            .where(
              and(
                eq(cascadeDeletions.resource, resource),
                eq(cascadeDeletions.localId, localId),
              ),
            );
        }
        if (marker.data) {
          const [inserted] = await db
            .insert(cascadeDeletions)
            .values({
              resource,
              localId,
              deletedAt: saved.deletedAt,
              ...marker.data,
            })
            .onConflictDoNothing()
            .returning({ id: cascadeDeletions.localId });
          if (!inserted) {
            throw new Error(
              "Conflict error. Duplicate cascade member or position for " +
                resource,
            );
          }
        }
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
