import { sql } from "drizzle-orm";
import * as pgCore from "drizzle-orm/pg-core";

export interface IConstraintColumns {
  variant: pgCore.PgColumn;
  subjectId: pgCore.PgColumn;
  capability: pgCore.PgColumn;
  label: pgCore.PgColumn;
  externalAccount: pgCore.PgColumn;
  version: pgCore.PgColumn;
  active: pgCore.PgColumn;
  model: pgCore.PgColumn;
  terms: pgCore.PgColumn;
  identityId: pgCore.PgColumn;
}

export function constraints(
  table: IConstraintColumns,
): pgCore.PgTableExtraConfigValue[] {
  return [
    pgCore
      .uniqueIndex("sps_rc_identity_principal")
      .on(table.identityId)
      .where(
        sql`${table.variant} NOT IN ('provider-assignment', 'provider-default', 'provider-owner')`,
      ),
    pgCore.check(
      "sps_rc_identity_connection_fields",
      sql`${table.variant} <> 'provider-connection' OR
      (${table.label} IS NOT NULL AND ${table.externalAccount} IS NOT NULL AND ${table.version} IS NOT NULL AND ${table.active} IS NOT NULL)`,
    ),
    pgCore.check(
      "sps_rc_identity_assignment_fields",
      sql`${table.variant} NOT IN ('provider-assignment','provider-default') OR
      (${table.capability} IS NOT NULL AND ${table.model} IS NOT NULL AND ${table.terms} IS NOT NULL)`,
    ),
  ];
}
