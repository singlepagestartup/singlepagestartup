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
    return rows.filter(
      (row) =>
        !localRoles.has(row.roleId) && !localPermissions.has(row.permissionId),
    );
  }
}
