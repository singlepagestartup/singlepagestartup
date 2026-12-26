import { generatedRoleOwner } from "@sps/backend-utils";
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
  declare repository: Repository;

  protected override async beforeLifecycleChange(
    action: "delete" | "restore" | "destroy",
    role: typeof Table.$inferSelect,
  ) {
    if (action === "destroy") {
      await this.module.rolesToPermissions.assertRoleRemoval(role.id);
    }
  }

  /** A shared role must outlive the owner until its remaining grants are reassigned. */
  async removeOwnerRoles(
    route: string,
    id: string,
    hasAssignees: (roleId: string) => Promise<boolean>,
  ) {
    const candidates = await this.repository.generatedRoleCandidates(id);
    for (const role of candidates) {
      const owner = generatedRoleOwner(role.slug);
      if (owner?.route !== route || owner.id !== id) continue;
      if (
        role.registration ||
        (await hasAssignees(role.id)) ||
        (await this.repository.hasStoredAssignments(role.id))
      ) {
        throw new Error(
          "Conflict error. Reassign the generated role's remaining access before permanent removal",
        );
      }
      await this.purgeForMaintenance(role.id);
    }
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
        return this.repository.activeIds(resource, ids);
      },
      permission: this.module.permission,
      rolesToPermissions: this.module.rolesToPermissions,
    }).execute(props);
  }
}
