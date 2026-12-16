import type { SubjectServiceDependencies } from "./index";

export class Service {
  constructor(
    protected readonly subject: SubjectServiceDependencies<
      "me" | "repository" | "isAuthorizedService"
    >,
  ) {}

  personalRoleId(subjectId: string) {
    return this.subject.repository.personalRoleId(subjectId);
  }

  existingPersonalRoleId(subjectId: string) {
    return this.subject.repository.personalRoleId(subjectId, false);
  }

  issueRecordPermissions(paths: readonly string[], roleIds: readonly string[]) {
    return this.subject.repository.issueRecordPermissions(paths, roleIds);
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
