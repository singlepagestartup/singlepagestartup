import { Repository as PermissionRepository } from "@sps/rbac/models/permission/backend/app/api/src/lib/repository";
import { Repository as RoleRepository } from "@sps/rbac/models/role/backend/app/api/src/lib/repository";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  DatabaseRepository,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import { inArray } from "drizzle-orm";
import { Table } from "@sps/rbac/relations/roles-to-permissions/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  protected override async beforeLifecycleChange(
    action: "delete" | "restore" | "destroy",
    record: typeof Table.$inferSelect,
  ) {
    if (action === "destroy") {
      await RoleRepository.assertRestrictedAfterRemoval(
        this.db,
        record.permissionId,
        { grantId: record.id },
      );
    }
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

  protected override async selectDumpRecords(
    rows: (typeof Table.$inferSelect)[],
  ) {
    const localRoles = await RoleRepository.installationRoleIds(this.db);
    const localPermissions = await PermissionRepository.installationGrantIds(
      this.db,
      this.appAssembly,
    );
    const grants = rows.filter(
      (row) =>
        !localRoles.has(row.roleId) && !localPermissions.has(row.permissionId),
    );
    // Refuse inconsistent projections even if the audience changed between queries.
    const restricted = new Set(grants.map((row) => row.permissionId));
    for (const { permissionId } of rows) {
      if (
        !localPermissions.has(permissionId) &&
        !restricted.has(permissionId)
      ) {
        throw new Error(
          `Data integrity error. Permission ${permissionId} would lose all roles during export. Review its audience before retrying.`,
        );
      }
    }
    return grants;
  }
}
