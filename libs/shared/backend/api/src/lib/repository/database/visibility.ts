import { getTableColumns, isNotNull, isNull, sql, type SQL } from "drizzle-orm";
import {
  getTableConfig,
  type PgColumn,
  type PgTable,
} from "drizzle-orm/pg-core";

interface IEndpoint {
  column: PgColumn;
  table: PgTable;
  target: PgColumn;
  discriminator?: { key: string; value: string; column: PgColumn };
}

// Only specialised writes may associate records outside this endpoint scope.
const linkScopes = new WeakMap<PgTable, SQL>();

export function registerLinkScope(table: PgTable, scope: SQL) {
  linkScopes.set(table, scope);
}

export function linkScope(table: PgTable) {
  return linkScopes.get(table);
}

const references = new WeakMap<PgTable, IEndpoint[]>();

const additional = new Map<PgTable, Map<PgColumn, PgTable>>();
const models = new Map<string, Map<string, PgTable>>();
const polymorphic = new Map<
  PgTable,
  { column: PgColumn; discriminator: string; model: string }
>();

/** Some relations have an application-level reference rather than a PostgreSQL constraint. */
export function registerRecordEndpoint(
  table: PgTable,
  column: PgColumn,
  targetTable: PgTable,
) {
  const links = additional.get(table) ?? new Map<PgColumn, PgTable>();
  links.set(column, targetTable);
  additional.set(table, links);
}

export function registerEndpointModel(
  module: string,
  model: string,
  table: PgTable,
) {
  const targets = models.get(model) ?? new Map<string, PgTable>();
  targets.set(module, table);
  models.set(model, targets);
}

export function registerModuleEndpoint(
  table: PgTable,
  column: PgColumn,
  discriminator: string,
  model: string,
) {
  polymorphic.set(table, { column, discriminator, model });
}

export function recordEndpoints(table: PgTable): IEndpoint[] {
  const native = foreignKeys(table);
  const links = additional.get(table);
  const dynamic = polymorphic.get(table);
  if (!links && !dynamic) return native;
  const endpoints = [...native];
  for (const [column, target] of links ?? []) {
    endpoints.push({
      column,
      table: target,
      target: getTableColumns(target).id,
    });
  }
  if (dynamic) {
    const key = dynamic.discriminator;
    for (const [value, target] of models.get(dynamic.model) ?? []) {
      endpoints.push({
        column: dynamic.column,
        table: target,
        target: getTableColumns(target).id,
        discriminator: { key, value, column: getTableColumns(table)[key] },
      });
    }
  }
  return endpoints;
}

// PostgreSQL cannot enforce RESTRICT on application-defined endpoints.
// Hidden links still reference their endpoints and may be restored.
export function* logicalReferences(target: PgTable) {
  for (const [table, links] of additional) {
    for (const [column, endpoint] of links) {
      if (endpoint === target)
        yield { table, column, discriminator: undefined };
    }
  }
  for (const table of polymorphic.keys()) {
    for (const endpoint of recordEndpoints(table)) {
      if (endpoint.discriminator && endpoint.table === target) {
        yield {
          table,
          column: endpoint.column,
          discriminator: endpoint.discriminator,
        };
      }
    }
  }
}

function foreignKeys(table: PgTable): IEndpoint[] {
  if (!getTableColumns(table)?.deletedAt) return [];
  const cached = references.get(table);
  if (cached) {
    return cached;
  }
  const endpoints: IEndpoint[] = [];
  for (const key of getTableConfig(table).foreignKeys) {
    const { columns, foreignColumns, foreignTable } = key.reference();
    if (columns.length === 1 && getTableColumns(foreignTable).deletedAt) {
      const column =
        Object.values(getTableColumns(table)).find(
          (candidate) => candidate.name === columns[0].name,
        ) ?? columns[0];
      endpoints.push({
        column,
        table: foreignTable,
        target: foreignColumns[0],
      });
    }
  }
  references.set(table, endpoints);
  return endpoints;
}

export function recordState(table: PgTable, deleted?: "only") {
  const marker = getTableColumns(table)?.deletedAt;
  if (!marker) return deleted === "only" ? sql`false` : undefined;
  return deleted === "only" ? isNotNull(marker) : isNull(marker);
}

export function activeRecord(table: PgTable): SQL {
  return recordState(table) ?? sql`true`;
}
