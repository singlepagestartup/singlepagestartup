import { route as fileRoute } from "@sps/file-storage/models/file/sdk/model";
import type { Repository } from "../../repository";
import { createModule } from "../module";
import { createModules } from "@sps/rbac/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/models/role/backend/repository/database";

import { Service as PublicResourceIdsService } from "../startup/public-resource-ids";
import type { IPublicResourceIdsParams } from "@sps/rbac/models/role/sdk/model";

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  withGrantLock<T>(key: string, operation: () => Promise<T>) {
    return this.repository.withGrantLock(key, operation);
  }

  async personalRoles(ids: string[]) {
    const roles = await this.repository.storedByIds(ids);
    return roles.filter((role) => role.variant === "personal");
  }

  async lockForGrant(roleIds: string[]) {
    const rows = await this.repository.lockActive(roleIds);
    if (rows.length !== roleIds.length)
      throw new Error("Conflict error. Cannot grant a removed role");
  }

  declare repository: Repository;

  protected override async beforeLifecycleChange(
    action: "delete" | "restore" | "destroy",
    role: typeof Table.$inferSelect,
  ) {
    if (action === "destroy") {
      await this.module.rolesToPermissions.assertRoleRemoval(role.id);
    }
  }

  async removePersonalRole(role: typeof Table.$inferSelect, assigned: boolean) {
    if (role.variant !== "personal") return;
    if (
      role.availableOnRegistration ||
      assigned ||
      (await this.module.rolesToPermissions.hasStoredRole(role.id)) ||
      (await this.module.rolesToEcommerceModuleProducts.hasStoredRole(role.id))
    ) {
      throw new Error(
        "Conflict error. Reassign the personal role's remaining access before permanent removal",
      );
    }
    await this.purgeForMaintenance(role.id);
  }

  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  get module() {
    return this.appAssembly.getOrCreate(createModule);
  }

  publicResourceIds(props: IPublicResourceIdsParams) {
    return new PublicResourceIdsService({
      activeIds: async (resource, ids) => {
        if (!ids.length) return [];
        if (resource === fileRoute) {
          const files = await this.modules.fileStorage.file.publicMetadata({
            params: {
              filters: {
                and: [{ column: "id", method: "inArray", value: ids }],
              },
            },
          });
          return files.map(({ id }) => id);
        }
        const service = this.recordService(resource);
        if (!service) return [];
        const rows = await service.find({
          params: {
            filters: { and: [{ column: "id", method: "inArray", value: ids }] },
          },
        });
        return rows.map(({ id }) => String(id));
      },
      permission: this.module.permission,
      rolesToPermissions: this.module.rolesToPermissions,
    }).execute(props);
  }
}
