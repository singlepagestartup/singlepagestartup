import { Repository as PermissionRepository } from "@sps/rbac/models/permission/backend/app/api/src/lib/repository";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { DatabaseRepository } from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/relations/permissions-to-billing-module-currencies/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  protected override async selectDumpRecords(
    rows: (typeof Table.$inferSelect)[],
  ) {
    if (!rows.length) {
      return rows;
    }
    const local = await PermissionRepository.installationGrantIds(
      this.db,
      this.appAssembly,
    );
    return rows.filter((row) => !local.has(row.permissionId));
  }
}
