import { isNull, and, eq, inArray, ne } from "drizzle-orm";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  DatabaseRepository,
  trackRepositoryRead,
} from "@sps/shared-backend-api";

import { Table } from "@sps/rbac/relations/roles-to-permissions/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async storedRoleIds(permissionIds: string[]) {
    if (!permissionIds.length) return [];
    await trackRepositoryRead(Table, this.db, {
      and: [
        { column: "permissionId", method: "inArray", value: permissionIds },
      ],
    });
    const rows = await this.db
      .selectDistinct({ id: Table.roleId })
      .from(Table)
      .where(inArray(Table.permissionId, permissionIds));
    return rows.map(({ id }) => id);
  }

  async hasStoredRole(roleId: string) {
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "roleId", method: "eq", value: roleId }],
    });
    return Boolean(await this.db.$count(Table, eq(Table.roleId, roleId)));
  }

  async insertMissing(rows: (typeof Table.$inferInsert)[]) {
    if (!rows.length) return;
    await this.db
      .insert(Table)
      .values(rows)
      .onConflictDoNothing({
        target: [Table.roleId, Table.permissionId],
        where: isNull(Table.deletedAt),
      });
  }

  /** Serialize purges sharing a permission. Even a hidden permission may later be restored. */
  async hasOtherGrant(
    permissionId: string,
    removed: { roleId: string } | { grantId: string },
  ) {
    const db = this.db;
    await trackRepositoryRead(Table, db, {
      and: [{ column: "permissionId", method: "eq", value: permissionId }],
    });
    const [remaining] = await db
      .select({ id: Table.id })
      .from(Table)
      .where(
        and(
          eq(Table.permissionId, permissionId),
          "roleId" in removed
            ? ne(Table.roleId, removed.roleId)
            : ne(Table.id, removed.grantId),
        ),
      )
      .limit(1);
    return Boolean(remaining);
  }

  async storedPermissionIds(roleId: string) {
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "roleId", method: "eq", value: roleId }],
    });
    const grants = await this.db
      .selectDistinct({ id: Table.permissionId })
      .from(Table)
      .where(eq(Table.roleId, roleId))
      .orderBy(Table.permissionId);
    return grants.map(({ id }) => id);
  }

  /** A hidden role or binding keeps its permission private without granting access. */
  async restrictedPermissionIds(permissionIds: string[]) {
    if (!permissionIds.length) {
      return new Set<string>();
    }
    await trackRepositoryRead(Table, this.db, {
      and: [
        { column: "permissionId", method: "inArray", value: permissionIds },
      ],
    });
    const rows = await this.db
      .selectDistinct({ id: Table.permissionId })
      .from(Table)
      .where(inArray(Table.permissionId, permissionIds));
    return new Set(rows.map(({ id }) => id));
  }
}
