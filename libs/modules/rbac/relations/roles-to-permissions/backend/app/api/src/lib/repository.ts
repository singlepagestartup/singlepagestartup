import { Repository as PermissionRepository } from "@sps/rbac/models/permission/backend/app/api/src/lib/repository";
import { Repository as RoleRepository } from "@sps/rbac/models/role/backend/app/api/src/lib/repository";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { DatabaseRepository } from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/relations/roles-to-permissions/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  protected override async selectDumpRecords(
    rows: (typeof Table.$inferSelect)[],
  ) {
    const localRoles = await RoleRepository.installationRoleIds(this.db);
    const localPermissions = await PermissionRepository.installationGrantIds(
      this.db,
    );
    const grants = rows.filter(
      (row) =>
        !localRoles.has(row.roleId) && !localPermissions.has(row.permissionId),
    );
    // A grant without roles is public. Omitting the last role changes its audience.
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
