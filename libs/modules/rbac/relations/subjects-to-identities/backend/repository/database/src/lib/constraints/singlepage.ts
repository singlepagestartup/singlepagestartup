import { sql } from "drizzle-orm";
import * as pgCore from "drizzle-orm/pg-core";

export interface IConstraintColumns {
  variant: pgCore.PgColumn;
  deletedAt: pgCore.PgColumn;
  subjectId: pgCore.PgColumn;
  label: pgCore.PgColumn;
  externalAccount: pgCore.PgColumn;
  version: pgCore.PgColumn;
  active: pgCore.PgColumn;
  identityId: pgCore.PgColumn;
}

export function constraints(
  table: IConstraintColumns,
): pgCore.PgTableExtraConfigValue[] {
  return [
    pgCore.uniqueIndex("sps_rc_identity_principal").on(table.identityId),
    pgCore
      .uniqueIndex("sps_rc_subject_current_provider_connection")
      .on(table.subjectId)
      .where(
        sql`${table.variant} = 'provider-connection' AND ${table.deletedAt} IS NULL`,
      ),
    pgCore.check(
      "sps_rc_identity_connection_fields",
      sql`${table.variant} <> 'provider-connection' OR
      (${table.label} IS NOT NULL AND ${table.externalAccount} IS NOT NULL AND ${table.version} IS NOT NULL AND ${table.active} IS NOT NULL)`,
    ),
    pgCore.check(
      "sps_rc_identity_supported_provider_variant",
      sql`${table.variant} NOT LIKE 'provider-%' OR ${table.variant} IN ('provider-connection','provider-connection-history')`,
    ),
  ];
}
