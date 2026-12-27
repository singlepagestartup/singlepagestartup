import { createModule } from "../module";
import { createModules } from "@sps/rbac/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { privateRecordResource } from "@sps/shared-utils";
import { Table } from "@sps/rbac/relations/roles-to-permissions/backend/repository/database";
import type { Repository } from "../../repository";

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  // Archived restrictions prevent a permission from silently becoming public.
  restrictionHistory(alias: string) {
    return this.selectProjection(alias, undefined, true);
  }

  storedRoleIds(permissionIds: string[]) {
    return this.repository.storedRoleIds(permissionIds);
  }

  hasStoredRole(roleId: string) {
    return (this.repository as Repository).hasStoredRole(roleId);
  }

  async grantPermissions(
    roleIds: readonly string[],
    permissions: readonly { id: string }[],
  ) {
    await this.repository.insertMissing(
      permissions.flatMap(({ id }) =>
        roleIds.map((roleId) => ({ roleId, permissionId: id })),
      ),
    );
  }

  declare repository: Repository;

  protected override async beforeLifecycleChange(
    action: "delete" | "restore" | "destroy",
    grant: typeof Table.$inferSelect,
  ) {
    if (action === "destroy") {
      await this.assertRestrictedAfterRemoval(grant.permissionId, {
        grantId: grant.id,
      });
    }
  }

  async assertRoleRemoval(roleId: string) {
    const ids = await this.repository.storedPermissionIds(roleId);
    for (const id of ids)
      await this.assertRestrictedAfterRemoval(id, { roleId });
  }

  private async assertRestrictedAfterRemoval(
    permissionId: string,
    removed: { roleId: string } | { grantId: string },
  ) {
    await this.module.permission.lockForGrantRemoval(permissionId);
    if (!(await this.repository.hasOtherGrant(permissionId, removed))) {
      throw new Error(
        "Conflict error. Destroy the restricted permission or assign a replacement role first",
      );
    }
  }

  // An inactive role or link cannot turn a restricted permission into a public one.
  async resolveActivePermission(
    props: Parameters<
      ReturnType<typeof createModule>["permission"]["resolveByRoute"]
    >[0],
  ) {
    const result = await this.module.permission.resolveByRoute(props);
    if (!result.permission) return result;
    const { id, path } = result.permission;
    const privateRoute = privateRecordResource(path);
    if (!privateRoute && !(await this.restrictedPermissionIds([id])).has(id)) {
      return result;
    }
    const active = await this.find({
      params: {
        filters: {
          and: [{ column: "permissionId", method: "eq", value: id }],
        },
        limit: 1,
      },
    });
    return active.length ? result : { ...result, permission: undefined };
  }

  restrictedPermissionIds(permissionIds: string[]) {
    return this.repository.restrictedPermissionIds(permissionIds);
  }

  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  get module() {
    return this.appAssembly.getOrCreate(createModule);
  }
}
