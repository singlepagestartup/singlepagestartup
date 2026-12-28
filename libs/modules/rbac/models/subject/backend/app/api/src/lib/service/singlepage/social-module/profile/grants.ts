import type { Service as PermissionService } from "@sps/rbac/models/permission/backend/app/api/src/lib/service";
import type { Service as RoleService } from "@sps/rbac/models/role/backend/app/api/src/lib/service";
import type { Service as RolesToPermissionsService } from "@sps/rbac/relations/roles-to-permissions/backend/app/api/src/lib/service";
import type { Service as SubjectsToRolesService } from "@sps/rbac/relations/subjects-to-roles/backend/app/api/src/lib/service";

export interface IConstructorProps {
  permission: PermissionService;
  role: RoleService;
  rolesToPermissions: RolesToPermissionsService;
  subjectsToRoles: SubjectsToRolesService;
}

export class Service {
  constructor(private readonly services: IConstructorProps) {}

  async assigned(subjectId: string) {
    const { subjectsToRoles, role, rolesToPermissions, permission } =
      this.services;
    const links = await subjectsToRoles.find({
      params: {
        filters: {
          and: [{ column: "subjectId", method: "eq", value: subjectId }],
        },
      },
    });
    if (!links.length) return [];
    const roles = await role.find({
      params: {
        filters: {
          and: [
            {
              column: "id",
              method: "inArray",
              value: links.map((link) => link.roleId),
            },
          ],
        },
      },
    });
    const ids = roles
      .filter((item) => !item.availableOnRegistration)
      .map((item) => item.id);
    if (!ids.length) return [];
    const bindings = await rolesToPermissions.find({
      params: {
        filters: { and: [{ column: "roleId", method: "inArray", value: ids }] },
      },
    });
    if (!bindings.length) return [];
    const permissions = await permission.find({
      params: {
        filters: {
          and: [
            {
              column: "id",
              method: "inArray",
              value: [...new Set(bindings.map((link) => link.permissionId))],
            },
            { column: "type", method: "eq", value: "HTTP" },
          ],
        },
      },
    });
    const byId = new Map(permissions.map((item) => [item.id, item]));
    return bindings.flatMap(({ roleId, permissionId }) => {
      const item = byId.get(permissionId);
      return item ? [{ roleId, method: item.method, path: item.path }] : [];
    });
  }

  async exclusive(subjectId: string, roleIds: string[]) {
    const ids = [...new Set(roleIds)];
    if (!ids.length) return;
    const exclusive: string[] = [];
    for (const roleId of ids) {
      const links = await this.services.subjectsToRoles.storedAssignments({
        roleId,
      });
      if (
        !links.some(
          (link) => link.subjectId === subjectId && !link.deletedAt,
        ) ||
        links.some((link) => link.subjectId !== subjectId)
      )
        continue;
      if (
        await this.services.role.module.rolesToEcommerceModuleProducts.hasStoredRole(
          roleId,
        )
      )
        continue;
      exclusive.push(roleId);
    }
    if (exclusive.length > 1)
      throw new Error(
        "Conflict error. Multiple profile roles have the same grant",
      );
    if (!exclusive.length) return;
    const [existing] = await this.services.role.find({
      params: {
        filters: { and: [{ column: "id", method: "eq", value: exclusive[0] }] },
      },
    });
    if (
      !existing ||
      existing.variant !== "default" ||
      existing.availableOnRegistration
    )
      throw new Error("Conflict error. Profile role unavailable");
    return existing;
  }
}
