import { Table as Permission } from "@sps/rbac/models/permission/backend/repository/database";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  DatabaseRepository,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import { and, eq, inArray, ne } from "drizzle-orm";
import { Table } from "@sps/rbac/relations/roles-to-permissions/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  /** Serialize purges sharing a permission. Even a hidden permission may later be restored. */
  async hasOtherGrant(
    permissionId: string,
    removed: { roleId: string } | { grantId: string },
  ) {
    const db = this.db;
    await trackRepositoryRead(Permission, db, {
      and: [{ column: "id", method: "eq", value: permissionId }],
    });
    await db
      .select({ id: Permission.id })
      .from(Permission)
      .where(eq(Permission.id, permissionId))
      .for("update");
    await trackRepositoryRead(
      Table,
      db,
      { and: [{ column: "permissionId", method: "eq", value: permissionId }] },
      { endpoints: false },
    );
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
    await trackRepositoryRead(
      Table,
      this.db,
      { and: [{ column: "roleId", method: "eq", value: roleId }] },
      { endpoints: false },
    );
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
