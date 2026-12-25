import type { IModel } from "@sps/rbac/models/permission/sdk/model";
import type { FindServiceProps } from "@sps/shared-backend-api";
import { isExactResourceGrant } from "@sps/shared-utils";
import {
  publicResourceIdsSchema,
  type IPublicResourceIdsParams,
} from "@sps/rbac/models/role/sdk/model";

interface IRead<T> {
  find(props?: FindServiceProps): Promise<T[]>;
}
export interface IDependencies {
  permission: IRead<IModel>;
  rolesToPermissions: {
    restrictedPermissionIds(permissionIds: string[]): Promise<Set<string>>;
  };
  activeIds(resource: string, ids: string[]): Promise<string[]>;
}

/** Concrete public grants are candidates; callers still read the resource anonymously. */
export class Service {
  constructor(private readonly dependencies: IDependencies) {}

  async execute(props: IPublicResourceIdsParams): Promise<string[]> {
    const parsed = publicResourceIdsSchema.safeParse(props);
    if (!parsed.success) {
      throw new Error("Validation error. Invalid API resource path");
    }
    const { resource } = parsed.data;
    const ids = new Set<string>();
    let offset = 0;
    let hasPermissions = true;
    while (hasPermissions) {
      const permissions = await this.dependencies.permission.find({
        params: {
          filters: {
            and: [
              { column: "type", method: "eq", value: "HTTP" },
              { column: "method", method: "eq", value: "GET" },
              { column: "path", method: "like", value: resource + "/" },
            ],
          },
          orderBy: { and: [{ column: "id", method: "asc" }] },
          limit: 100,
          offset,
        },
      });
      const exact = permissions.filter((permission) =>
        isExactResourceGrant(resource, permission.path),
      );
      if (exact.length) {
        const bound =
          await this.dependencies.rolesToPermissions.restrictedPermissionIds(
            exact.map(({ id }) => id),
          );
        const candidates = exact
          .filter(({ id }) => !bound.has(id))
          .map(({ path }) => path.slice(resource.length + 1));
        for (const id of await this.dependencies.activeIds(
          resource,
          candidates,
        )) {
          ids.add(id);
        }
      }
      hasPermissions = permissions.length === 100;
      offset += 100;
    }
    return [...ids].sort();
  }
}
