import { isNull } from "drizzle-orm";
import * as pgCore from "drizzle-orm/pg-core";

export interface IConstraintColumns {
  deletedAt: pgCore.PgColumn;
  roleId: pgCore.PgColumn;
  permissionId: pgCore.PgColumn;
}

export function constraints(
  table: IConstraintColumns,
): pgCore.PgTableExtraConfigValue[] {
  return [
    pgCore
      .uniqueIndex("sps_rc_role_permission_unique")
      .on(table.roleId, table.permissionId)
      .where(isNull(table.deletedAt)),
    pgCore
      .index("sps_rc_permission_role_lookup")
      .on(table.permissionId, table.roleId),
  ];
}
