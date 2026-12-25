import { readDump } from "@sps/shared-backend-api";
import { UUID_VALUE_REGEX } from "@sps/shared-utils";
import type { IPermissionDefault } from "@sps/rbac/models/subject/sdk/model";
import type { IModel as IPermission } from "@sps/rbac/models/permission/sdk/model";
import type { Service as PermissionService } from "@sps/rbac/models/permission/backend/app/api/src/lib/service";
import type { Service as RolesToPermissionsService } from "@sps/rbac/relations/roles-to-permissions/backend/app/api/src/lib/service";

interface ILink {
  permissionId: string;
}

function routeKey(permission: Pick<IPermission, "method" | "path">) {
  return (
    permission.method + " " + permission.path.replace(/\[[^/\]]+\]/g, ":uuid")
  );
}

function restrictedRouteKeys(
  permissions: Pick<IPermission, "id" | "type" | "method" | "path">[],
  links: ILink[],
) {
  const restrictedIds = new Set<string>();
  for (const link of links) {
    if (typeof link.permissionId !== "string" || !link.permissionId) {
      throw new Error("Configuration error. Invalid permission link in RBAC");
    }
    restrictedIds.add(link.permissionId);
  }
  return permissions
    .filter((row) => row.type === "HTTP" && restrictedIds.has(row.id))
    .map(routeKey);
}

export class Service {
  constructor(
    private permission: PermissionService,
    private rolesToPermissions: RolesToPermissionsService,
  ) {}

  async execute() {
    const permissions = this.permission.repository.configuration?.repository;
    const roles = this.rolesToPermissions.repository.configuration?.repository;
    const permissionsToBillingModuleCurrencies =
      this.permission.module.permissionsToBillingModuleCurrencies;
    const billing =
      permissionsToBillingModuleCurrencies.repository.configuration?.repository;
    if (
      !permissions?.seed.active ||
      !roles?.seed.active ||
      !billing?.seed.active
    ) {
      return [];
    }

    const [
      defaults,
      roleLinks,
      billingLinks,
      installed,
      installedBillingLinks,
    ] = await Promise.all([
      readDump<
        Pick<IPermission, "id" | "type" | "method" | "path" | "deletedAt">
      >(permissions.dump.directory),
      readDump<ILink>(roles.dump.directory),
      readDump<ILink>(billing.dump.directory),
      this.permission.find({
        params: {
          filters: { and: [{ column: "type", method: "eq", value: "HTTP" }] },
        },
      }),
      permissionsToBillingModuleCurrencies.find(),
    ]);
    const roleIds = await this.rolesToPermissions.restrictedPermissionIds(
      installed.map(({ id }) => id),
    );
    const restricted = new Set([
      ...restrictedRouteKeys(defaults, [...roleLinks, ...billingLinks]),
      ...restrictedRouteKeys(installed, [
        ...Array.from(roleIds, (permissionId) => ({ permissionId })),
        ...installedBillingLinks,
      ]),
    ]);
    const configured = new Set(installed.map(routeKey));
    const suggestions: IPermissionDefault[] = [];
    for (const row of defaults) {
      const key = routeKey(row);
      if (
        row.deletedAt ||
        /\/(?:deleted|:uuid\/(?:restore|destroy))\/?$/.test(key) ||
        row.type !== "HTTP" ||
        !row.path.startsWith("/api/") ||
        !["GET", "HEAD", "POST", "PATCH", "PUT", "DELETE"].includes(
          row.method,
        ) ||
        row.path.includes("*") ||
        row.path.split("/").some((part) => UUID_VALUE_REGEX.test(part)) ||
        restricted.has(key)
      ) {
        continue;
      }
      suggestions.push({
        type: row.type,
        method: row.method,
        path: row.path,
        configured: configured.has(key),
      });
    }
    return suggestions.sort(
      (left, right) =>
        left.path.localeCompare(right.path) ||
        left.method.localeCompare(right.method),
    );
  }
}
