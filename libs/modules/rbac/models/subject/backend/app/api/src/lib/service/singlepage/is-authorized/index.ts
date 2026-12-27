import {
  RBAC_JWT_SECRET,
  RBAC_READ_CACHE_TTL_MS,
  UUID_VALUE_REGEX,
  normalizeRoutePath,
} from "@sps/shared-utils";
import { createSnapshotCache, type IRepository } from "@sps/shared-backend-api";
import type { Service as PermissionService } from "@sps/rbac/models/permission/backend/app/api/src/lib/service";
import type { Service as RolesToPermissionsService } from "@sps/rbac/relations/roles-to-permissions/backend/app/api/src/lib/service";
import type { Service as Visibility } from "../record-visibility";
import { verifyJwt } from "@sps/backend-utils";
import type { Service as SubjectsToRolesService } from "@sps/rbac/relations/subjects-to-roles/backend/app/api/src/lib/service";
import { isRbacSubjectTokenRevoked } from "@sps/rbac/models/subject/sdk/model";

export type IExecuteProps = {
  permission: {
    route: string;
    method: string;
    type: "HTTP";
  };
  authorization: {
    value?: string;
  };
};

interface IAuthorizationServices {
  readableRecordPaths?: Visibility["readableRecordPaths"];
  permission: Pick<
    PermissionService,
    "resolveByRoute" | "resolveRootPermission"
  > &
    Partial<Pick<PermissionService, "resolveHttpActions">>;
  rolesToPermissions: Pick<RolesToPermissionsService, "find">;
  subjectsToRoles: Pick<SubjectsToRolesService, "assignmentsForAccess">;
}

interface IRouteRoles {
  permission?: { id: string };
  rootPermission?: { id: string };
  permissionRoles: string[];
}

export class Service {
  private readonly routeRoles = createSnapshotCache<IRouteRoles>({
    ttlMs: RBAC_READ_CACHE_TTL_MS,
    maxSize: 1024,
  });
  private readonly memberships = createSnapshotCache<string[]>({
    ttlMs: RBAC_READ_CACHE_TTL_MS,
    maxSize: 1024,
  });

  constructor(
    readonly repository: Pick<IRepository, "findFirstByField">,
    private readonly services: IAuthorizationServices,
  ) {}

  /** Resolve the subject of an unrevoked access token. */
  async getSubjectId(authorization: string) {
    const decoded = await verifyJwt(authorization, RBAC_JWT_SECRET as string, {
      type: "access",
    });
    const subjectId = decoded.subject?.["id"];
    if (typeof subjectId !== "string" || !subjectId) {
      throw new Error("Authentication error. No subject provided in the token");
    }

    const subject = await this.repository.findFirstByField("id", subjectId);
    if (!subject) {
      throw new Error("Authentication error. Subject not found");
    }
    if (isRbacSubjectTokenRevoked({ subject, issuedAt: decoded.iat })) {
      throw new Error("Authentication error. Token revoked");
    }
    return subjectId;
  }

  protected async getSubjectRoleIds(subjectId: string) {
    const ids = await this.memberships(subjectId, async () => {
      const subjectsToRoles =
        await this.services.subjectsToRoles.assignmentsForAccess(subjectId);
      return subjectsToRoles.map(({ roleId }) => roleId);
    });
    return new Set(ids);
  }

  protected async getRoleIdsByPermissionId(permissionId?: string) {
    if (!permissionId) {
      return [];
    }
    const rolesToPermissions = await this.services.rolesToPermissions.find({
      params: {
        filters: {
          and: [{ column: "permissionId", method: "eq", value: permissionId }],
        },
      },
    });
    return rolesToPermissions.map(({ roleId }) => roleId);
  }

  /** Verify that the subject holds a role with the root wildcard grant. */
  async hasRootPermission(subjectId: string): Promise<boolean> {
    const root = await this.services.permission.resolveRootPermission("HTTP");
    if (!root) {
      return false;
    }
    const roles = await this.getSubjectRoleIds(subjectId);
    return this.hasRootRole(root.id, roles);
  }

  protected async hasRootRole(
    permissionId: string,
    roles: ReadonlySet<string>,
  ) {
    if (!roles.size) {
      return false;
    }
    const rootRoles = await this.getRoleIdsByPermissionId(permissionId);
    return rootRoles.some((id) => roles.has(id));
  }

  async execute(props: IExecuteProps) {
    if (!RBAC_JWT_SECRET) {
      throw new Error("Configuration error. RBAC_JWT_SECRET is not defined");
    }

    let subjectId: string | undefined;
    if (props.authorization.value) {
      subjectId = await this.getSubjectId(props.authorization.value);
    }
    const decision = await this.canPerform(subjectId, props.permission);
    if (!decision) {
      throw new Error(
        `Permission error. You do not have access to this resource: ${JSON.stringify(props.permission)}`,
      );
    }
    return decision;
  }

  async canPerform(
    subjectId: string | undefined,
    permission: IExecuteProps["permission"],
  ) {
    const resolution = await this.resolveRoles(permission);
    return this.decide(subjectId, resolution);
  }

  async allowedActions(
    subjectId: string,
    actions: readonly IExecuteProps["permission"][],
  ) {
    if (!actions.length) {
      return [];
    }
    if (!this.services.permission.resolveHttpActions) {
      return Promise.all(
        actions.map(async (permission) =>
          Boolean(await this.canPerform(subjectId, permission)),
        ),
      );
    }
    const resolved = await this.services.permission.resolveHttpActions(actions);
    const ids = new Set(
      resolved.flatMap(({ permission, rootPermission }) =>
        [permission?.id, rootPermission?.id].filter((id): id is string =>
          Boolean(id),
        ),
      ),
    );
    const links = ids.size
      ? await this.services.rolesToPermissions.find({
          params: {
            filters: {
              and: [
                { column: "permissionId", method: "inArray", value: [...ids] },
              ],
            },
          },
        })
      : [];
    const rolesByPermission = new Map<string, string[]>();
    for (const { permissionId, roleId } of links) {
      const current = rolesByPermission.get(permissionId) ?? [];
      current.push(roleId);
      rolesByPermission.set(permissionId, current);
    }
    const roles = await this.getSubjectRoleIds(subjectId);
    return Promise.all(
      resolved.map(async ({ permission, rootPermission }) => {
        const decision = await this.decide(
          subjectId,
          {
            permission,
            rootPermission,
            permissionRoles: permission
              ? (rolesByPermission.get(permission.id) ?? [])
              : [],
          },
          false,
          roles,
          rootPermission
            ? (rolesByPermission.get(rootPermission.id) ?? [])
            : [],
        );
        return Boolean(decision);
      }),
    );
  }

  private resolveRoles(permission: IExecuteProps["permission"]) {
    const { type, method, route } = permission;
    return this.routeRoles(JSON.stringify([type, method, route]), async () => {
      const { permission, rootPermission } =
        await this.services.permission.resolveByRoute({
          permission: { type, method, route },
        });
      const permissionRoles = await this.getRoleIdsByPermissionId(
        permission?.id,
      );
      return {
        permission: permission && { id: permission.id },
        rootPermission: rootPermission && { id: rootPermission.id },
        permissionRoles,
      };
    });
  }

  /** Explicit grant for an already identified caller and a private stream. */
  async canReadExact(
    subjectId: string,
    route: string,
    method: string,
    allowRoot = false,
  ) {
    if (method !== "GET" && method !== "HEAD") {
      return false;
    }
    const resolution = await this.services.permission.resolveByRoute({
      permission: { type: "HTTP", method, route },
      exactOnly: true,
    });
    if (!resolution.permission) {
      return false;
    }
    const decision = await this.decide(
      subjectId,
      allowRoot ? resolution : { ...resolution, rootPermission: undefined },
      true,
    );
    return Boolean(decision);
  }

  async canReadRecord(subjectId: string | undefined, route: string) {
    return (await this.canReadRecords(subjectId, [route])).has(
      normalizeRoutePath(route).replace(/\/$/, ""),
    );
  }

  /** Domain readers batch explicit GET permissions on concrete record IDs. */
  async canReadRecords(
    subjectId: string | undefined,
    routes: readonly string[],
  ) {
    const paths = [
      ...new Set(
        routes
          .map((route) => normalizeRoutePath(route).replace(/\/$/, ""))
          .filter((path) =>
            UUID_VALUE_REGEX.test(path.split("/").at(-1) ?? ""),
          ),
      ),
    ];
    if (!paths.length) {
      return new Set<string>();
    }
    if (!this.services.readableRecordPaths)
      throw new Error("Missing Subject record visibility service");
    return this.services.readableRecordPaths(subjectId, paths);
  }

  protected async decide(
    subjectId: string | undefined,
    resolution: Pick<IRouteRoles, "permission" | "rootPermission"> & {
      permissionRoles?: string[];
    },
    requireRole = false,
    subjectRoles?: ReadonlySet<string>,
    rootRoles?: string[],
  ) {
    const { permission, rootPermission } = resolution;
    const permissionRoles =
      resolution.permissionRoles ??
      (await this.getRoleIdsByPermissionId(permission?.id));
    if (permission && !permissionRoles.length) {
      if (requireRole) {
        return;
      }
      return { ok: true, public: true };
    }
    if (!subjectId) {
      return;
    }
    const roles = subjectRoles ?? (await this.getSubjectRoleIds(subjectId));
    if (permissionRoles.some((id) => roles.has(id))) {
      return { ok: true, public: false };
    }
    if (
      rootPermission &&
      (rootRoles
        ? rootRoles.some((id) => roles.has(id))
        : await this.hasRootRole(rootPermission.id, roles))
    ) {
      return { ok: true, public: false };
    }
    return;
  }
}
