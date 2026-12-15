import type { SubjectServiceDependencies } from "./index";

export class Service {
  constructor(
    protected readonly subject: SubjectServiceDependencies<"me" | "repository">,
  ) {}

  personalRoleId(subjectId: string) {
    return this.subject.repository.personalRoleId(subjectId);
  }

  async currentSubjectId(token: string) {
    const actor = await this.subject.me({ token });
    if (!actor || actor.variant === "hidden" || actor.variant === "anonymous") {
      return undefined;
    }
    return actor.id;
  }

  async isAuthenticated(subjectId: string, current: boolean) {
    // The existing personal path also serves subject-scoped machine grants.
    if (!current) {
      return true;
    }
    const [identity] = await this.subject.module.subjectsToIdentities.find({
      params: {
        filters: {
          and: [{ column: "subjectId", method: "eq", value: subjectId }],
        },
        limit: 1,
      },
    });
    return Boolean(identity);
  }

  async hasGrant(
    subjectId: string,
    path: string,
    method: string,
    requiredRoles?: string | readonly string[],
  ) {
    return this.hasGrants(subjectId, [path], method, requiredRoles);
  }

  async hasGrants(
    subjectId: string,
    paths: readonly string[],
    method: string,
    requiredRoles?: string | readonly string[],
  ) {
    const roleIds =
      typeof requiredRoles === "string" ? [requiredRoles] : requiredRoles;
    if (paths.length === 0 || roleIds?.length === 0) {
      return false;
    }

    const { permissions, links } = await this.grants(paths, [method]);
    if (!links.length) {
      return false;
    }

    const grants = await this.subject.module.subjectsToRoles.find({
      params: {
        filters: {
          and: [
            { column: "subjectId", method: "eq", value: subjectId },
            ...(roleIds
              ? [
                  {
                    column: "roleId",
                    method: "inArray" as const,
                    value: [...roleIds],
                  },
                ]
              : []),
          ],
        },
      },
    });
    const roles = new Set(grants.map((entry) => entry.roleId));
    const pathByPermission = new Map(
      permissions.map(({ id, path }) => [id, path]),
    );
    const pathsByRole = new Map<string, Set<string>>();
    for (const { roleId, permissionId } of links) {
      const path = pathByPermission.get(permissionId);
      if (
        !path ||
        !roles.has(roleId) ||
        (roleIds && !roleIds.includes(roleId))
      ) {
        continue;
      }
      const grantedPaths = pathsByRole.get(roleId) ?? new Set<string>();
      grantedPaths.add(path);
      pathsByRole.set(roleId, grantedPaths);
    }
    return [...pathsByRole.values()].some((grantedPaths) =>
      paths.every((path) => grantedPaths.has(path)),
    );
  }

  async grants(paths: readonly string[], methods: readonly string[]) {
    const { permission, rolesToPermissions } = this.subject.module.role.module;
    if (paths.length === 0) {
      return { permissions: [], links: [] };
    }
    const permissions = await permission.find({
      params: {
        filters: {
          and: [
            { column: "type", method: "eq", value: "HTTP" },
            { column: "path", method: "inArray", value: [...paths] },
            { column: "method", method: "inArray", value: [...methods] },
          ],
        },
      },
    });
    const links = permissions.length
      ? await rolesToPermissions.find({
          params: {
            filters: {
              and: [
                {
                  column: "permissionId",
                  method: "inArray",
                  value: permissions.map((row) => row.id),
                },
              ],
            },
          },
        })
      : [];
    return { permissions, links };
  }

  async setRole(
    path: string,
    methods: readonly ("GET" | "HEAD")[],
    roleId: string,
    grant: boolean,
  ) {
    const { permission, rolesToPermissions } = this.subject.module.role.module;
    const { permissions, links } = await this.grants([path], methods);
    const current = links.filter((link) => link.roleId === roleId);
    if (!grant) {
      for (const link of current) {
        await rolesToPermissions.delete({ id: link.id });
      }
      // A revoked grant must not become an explicit public Permission.
      for (const row of permissions) {
        if (
          current.some((link) => link.permissionId === row.id) &&
          !links.some(
            (link) => link.permissionId === row.id && link.roleId !== roleId,
          )
        ) {
          await permission.delete({ id: row.id });
        }
      }
      return;
    }
    for (const method of methods) {
      const row =
        permissions.find((item) => item.method === method) ??
        (await permission.create({ data: { type: "HTTP", method, path } }));
      if (!current.some((link) => link.permissionId === row.id)) {
        await rolesToPermissions.create({
          data: { permissionId: row.id, roleId },
        });
      }
    }
  }
}
