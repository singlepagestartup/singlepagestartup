import { Table as Permission } from "@sps/rbac/models/permission/backend/repository/database";
import { Repository as PermissionRepository } from "@sps/rbac/models/permission/backend/app/api/src/lib/repository";
import { eq } from "drizzle-orm";
import { Table as Role } from "@sps/rbac/models/role/backend/repository/database";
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
    const personal = new Set(
      (
        await this.db
          .select({ id: Role.id })
          .from(Role)
          .where(eq(Role.variant, "personal"))
      ).map((row) => row.id),
    );
    const local = new Set(
      (
        await this.db
          .select({
            id: Permission.id,
            type: Permission.type,
            method: Permission.method,
            path: Permission.path,
          })
          .from(Permission)
      )
        .filter(PermissionRepository.installationGrant)
        .map((row) => row.id),
    );
    return rows.filter(
      (row) => !personal.has(row.roleId) && !local.has(row.permissionId),
    );
  }
}
