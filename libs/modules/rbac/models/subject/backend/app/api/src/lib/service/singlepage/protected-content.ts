import type { SubjectServiceDependencies } from "./index";

export class Service {
  constructor(protected readonly subject: SubjectServiceDependencies<"me">) {}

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
    shared = false,
    requiredRoles?: string | readonly string[],
  ) {
    const roleIds =
      typeof requiredRoles === "string" ? [requiredRoles] : requiredRoles;
    if (roleIds?.length === 0) {
      return false;
    }

    const permission = await this.subject.module.role.module.permission.find({
      params: {
        filters: {
          and: [
            { column: "type", method: "eq", value: "HTTP" },
            { column: "method", method: "eq", value: method },
            { column: "path", method: "eq", value: path },
          ],
        },
      },
    });
    if (!permission.length) {
      return false;
    }

    const [links, grants] = await Promise.all([
      this.subject.module.role.module.rolesToPermissions.find({
        params: {
          filters: {
            and: [
              {
                column: "permissionId",
                method: "inArray",
                value: permission.map((entry) => entry.id),
              },
            ],
          },
        },
      }),
      this.subject.module.subjectsToRoles.find({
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
      }),
    ]);
    const roles = new Set(grants.map((entry) => entry.roleId));
    // A project-specific condition needs an evaluator in Startup. Never
    // interpret an unknown condition as unconditional access to protected content.
    return links.some(
      (entry) =>
        roles.has(entry.roleId) &&
        (!roleIds || roleIds.includes(entry.roleId)) &&
        (!shared || !entry.condition),
    );
  }

  async grants(paths: string[], methods: readonly ("GET" | "HEAD")[]) {
    const { permission, rolesToPermissions } = this.subject.module.role.module;
    const permissions = await permission.find({
      params: {
        filters: {
          and: [
            { column: "type", method: "eq", value: "HTTP" },
            { column: "path", method: "inArray", value: paths },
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
    if (current.some((link) => link.condition)) {
      throw new Error(
        "Conflict error. Conditional access must be managed in RBAC",
      );
    }
    if (!grant) {
      for (const link of current)
        await rolesToPermissions.delete({ id: link.id });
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
