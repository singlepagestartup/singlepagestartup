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

interface IRecordOwner {
  child: PgTable;
  placement: PgTable;
  childId: PgColumn;
  owner: PgTable;
  ownerId: PgColumn;
}

const owners = new WeakMap<PgTable, IRecordOwner>();
const placements = new WeakMap<PgTable, IRecordOwner>();
const contents = new WeakMap<PgTable, Map<PgTable, IRecordOwner>>();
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

/** Standalone records can be created before placement. Once placed, at least
 * one of their owners must still be active for normal reads. */
export function registerRecordOwner(
  child: PgTable,
  placement: PgTable,
  childId: PgColumn,
  owner: PgTable,
  ownerId: PgColumn,
) {
  const link = { child, placement, childId, owner, ownerId };
  owners.set(child, link);
  placements.set(placement, link);
  const links = contents.get(owner) ?? new Map<PgTable, IRecordOwner>();
  links.set(child, link);
  contents.set(owner, links);
}

export function recordContents(table: PgTable) {
  return contents.get(table)?.values() ?? [];
}

export function recordOwner(table: PgTable) {
  return owners.get(table);
}

export function recordPlacement(table: PgTable) {
  return placements.get(table);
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
// Include hidden placements because they remain in the full snapshot.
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

function condition(table: PgTable, path: Set<PgTable>, alias?: string): SQL {
  const marker = getTableColumns(table)?.deletedAt;
  if (!marker) {
    return sql`true`;
  }
  const field = (column: PgColumn) =>
    alias
      ? sql`${sql.identifier(alias)}.${sql.identifier(column.name)}`
      : sql`${column}`;
  const clauses = [isNull(field(marker))];
  if (!path.has(table)) {
    const seen = new Set(path).add(table);
    const owner = owners.get(table);
    // The placement query already checks both endpoints. Do not follow the
    // reverse link back to itself or accidentally shadow an outer SQL alias.
    if (owner && !path.has(owner.placement)) {
      const link = sql.identifier("record_placement_" + seen.size);
      const parent = "record_owner_" + seen.size;
      const key = sql`${link}.${sql.identifier(owner.childId.name)} = ${field(getTableColumns(table).id)}`;
      const target = sql`${link}.${sql.identifier(owner.ownerId.name)}`;
      const deleted = getTableColumns(owner.placement).deletedAt;
      clauses.push(sql`(
        not exists (select 1 from ${owner.placement} as ${link} where ${key})
        or exists (select 1 from ${owner.placement} as ${link}
          join ${owner.owner} as ${sql.identifier(parent)}
            on ${sql.identifier(parent)}.${sql.identifier(getTableColumns(owner.owner).id.name)} = ${target}
          where ${key} and ${link}.${sql.identifier(deleted.name)} is null
            and ${condition(owner.owner, seen, parent)})
      )`);
    }
    for (const endpoint of recordEndpoints(table)) {
      const key = field(endpoint.column);
      const name = "active_endpoint_" + seen.size;
      const target = sql`${sql.identifier(name)}.${sql.identifier(endpoint.target.name)}`;
      const match = sql`exists (select 1 from ${endpoint.table} as ${sql.identifier(name)}
        where ${endpoint.discriminator ? sql`${target}::text` : target} = ${key}
        and ${condition(endpoint.table, seen, name)})`;
      if (endpoint.discriminator) {
        const { column, value } = endpoint.discriminator;
        clauses.push(sql`(${field(column)} <> ${value} or ${match})`);
      } else if (endpoint.column.notNull) {
        clauses.push(match);
      } else {
        clauses.push(sql`(${key} is null or ${match})`);
      }
    }
  }
  return sql.join(clauses, sql` and `);
}

/** Scope normal queries, including links whose endpoints are themselves links. */
export function activeRecord(table: PgTable): SQL {
  return condition(table, new Set());
}

/** When restoring the existing placement, require both endpoints to be
 * active, but do not require a second placement for the same child. */
export function restorableEndpoint(table: PgTable, placement: PgTable): SQL {
  if (owners.get(table)?.placement === placement) {
    return condition(table, new Set([placement]));
  }
  return activeRecord(table);
}

export function recordState(table: PgTable, deleted?: "only") {
  const marker = getTableColumns(table)?.deletedAt;
  if (deleted === "only") {
    return marker ? isNotNull(marker) : sql`false`;
  }
  return marker ? activeRecord(table) : undefined;
}

export function endpointTables(
  table: PgTable,
  seen = new Set<PgTable>(),
  root = table,
): Set<PgTable> {
  const owner = owners.get(table);
  if (owner && owner.placement !== root) {
    seen.add(owner.placement);
    if (!seen.has(owner.owner)) {
      seen.add(owner.owner);
      endpointTables(owner.owner, seen, root);
    }
  }
  for (const endpoint of recordEndpoints(table)) {
    if (!seen.has(endpoint.table)) {
      seen.add(endpoint.table);
      endpointTables(endpoint.table, seen, root);
    }
  }
  return seen;
}
