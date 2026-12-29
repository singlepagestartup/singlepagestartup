import { route as placementRoute } from "@sps/blog/relations/articles-to-file-storage-module-files/sdk/model";
import type { SubjectServiceDependencies } from "./index";

export class Service {
  constructor(
    protected readonly subject: SubjectServiceDependencies<
      "me" | "repository" | "isAuthorizedService"
    >,
  ) {}

  personalRoleId(subjectId: string, create = true): Promise<string> {
    return this.subject.repository.withPersonalRoleLock(subjectId, async () => {
      const { role, subjectsToRoles } = this.subject.module;
      const links = await subjectsToRoles.assignmentsForAccess(subjectId);
      const roles = links.length
        ? await role.find({
            params: {
              filters: {
                and: [
                  {
                    column: "id",
                    method: "inArray",
                    value: links.map((link) => link.roleId),
                  },
                  { column: "variant", method: "eq", value: "personal" },
                ],
              },
              limit: 2,
            },
          })
        : [];
      if (roles.length > 1 || roles[0]?.availableOnRegistration)
        throw new Error("Conflict error. Personal role is ambiguous");
      if (roles.length) {
        const id = roles[0].id;
        await role.lockForGrant([id]);
        const owners = await subjectsToRoles.storedAssignments({ roleId: id });
        if (owners.some((link) => link.subjectId !== subjectId))
          throw new Error("Conflict error. Personal role is shared");
        if (
          !owners.some(
            (link) => link.subjectId === subjectId && !link.deletedAt,
          )
        )
          throw new Error("Conflict error. Personal role unavailable");
        return id;
      }
      if (
        !create ||
        (await subjectsToRoles.hasRetainedPersonalRole(subjectId))
      ) {
        throw new Error("Conflict error. Personal role unavailable");
      }
      const slug = `subject-${subjectId}`;
      const created = await role.create({
        data: {
          slug,
          title: slug,
          variant: "personal",
          availableOnRegistration: false,
        },
      });
      await subjectsToRoles.create({ data: { subjectId, roleId: created.id } });
      return created.id;
    });
  }

  existingPersonalRoleId(subjectId: string) {
    return this.personalRoleId(subjectId, false);
  }

  async issueRecordPermissions(
    paths: readonly string[],
    roleIds: readonly string[] = [],
  ) {
    if (!paths.length) return;
    const role = this.subject.module.role;
    const { permission, rolesToPermissions } = role.module;
    const roles = [...new Set(roleIds)].sort();
    await this.subject.repository.withGrantTransaction(async () => {
      if (roles.length) await role.lockForGrant(roles);
      const reads = await permission.ensureRecordReads(paths, roles.length > 0);
      if (roles.length) await rolesToPermissions.grantPermissions(roles, reads);
    });
  }

  removeRecordPermissions(paths: readonly string[]) {
    return this.subject.module.role.module.permission.removeRecordPermissions(
      paths,
    );
  }

  async hasIndependentFileGrant(
    subjectId: string,
    fileId: string,
    path: string,
    method: string,
  ) {
    const placements =
      await this.subject.modules.blog.articlesToFileStorageModuleFiles.storedForFile(
        fileId,
      );
    if (!placements.length) return true;
    const { permission, rolesToPermissions } = this.subject.module.role.module;
    const [assignments, grants, history] = await Promise.all([
      this.subject.module.subjectsToRoles.assignmentsForAccess(subjectId),
      this.grants([path], [method]),
      permission.storedReads(
        placements.map((link) => placementRoute + "/" + link.id),
      ),
    ]);
    const inherited = new Set(
      await rolesToPermissions.storedRoleIds(history.map((row) => row.id)),
    );
    return grants.links.some(
      (link) =>
        !inherited.has(link.roleId) &&
        assignments.some((a) => a.roleId === link.roleId),
    );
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

  hasGrant(subjectId: string, path: string, method: string) {
    return this.subject.isAuthorizedService.canReadExact(
      subjectId,
      path,
      method,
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
