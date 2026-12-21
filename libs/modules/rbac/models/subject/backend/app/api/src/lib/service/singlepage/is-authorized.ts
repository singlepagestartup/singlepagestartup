import {
  PUBLIC_READ_CACHE_MAX_SIZE,
  PUBLIC_READ_CACHE_TTL_MS,
  RBAC_JWT_SECRET,
  createMemoryCache,
  RouteMatcher,
  normalizeRoutePath,
} from "@sps/shared-utils";
import { operatorOnlyRoutes } from "@sps/rbac/models/permission/backend/app/api/src/lib/service/singlepage/sensitive-routes";
import {
  consistencyContext,
  isAdministrativeRoute,
  isRecordRoute,
  isRecordCollection,
  resourceIdentity,
  type IRepository,
} from "@sps/shared-backend-api";
import { Table as Permission } from "@sps/rbac/models/permission/backend/repository/database";
import { Table as RoleGrant } from "@sps/rbac/relations/roles-to-permissions/backend/repository/database";
import type { Service as PermissionService } from "@sps/rbac/models/permission/backend/app/api/src/lib/service";
import type { Service as RolesToPermissionsService } from "@sps/rbac/relations/roles-to-permissions/backend/app/api/src/lib/service";
import type { Repository as SubjectRepository } from "../../repository";
import { verifyJwt } from "@sps/backend-utils";
import type { Service as SubjectsToRolesService } from "@sps/rbac/relations/subjects-to-roles/backend/app/api/src/lib/service";
import {
  type IModel as ISubject,
  isRbacSubjectTokenRevoked,
  route as subjectRoute,
} from "@sps/rbac/models/subject/sdk/model";

const cache = createMemoryCache({ ttlMs: 30_000, maxSize: 10_000 });
const operatorOnlyOperations = new RouteMatcher(operatorOnlyRoutes);
const permissionResource = resourceIdentity(Permission);
const roleGrantResource = resourceIdentity(RoleGrant);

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
  permission: Pick<
    PermissionService,
    "resolveByRoute" | "resolveRootPermission" | "isSensitiveRoute"
  >;
  rolesToPermissions: Pick<RolesToPermissionsService, "find">;
  subjectsToRoles: Pick<SubjectsToRolesService, "find">;
}

export class Service {
  private readonly publicReads = createMemoryCache({
    ttlMs: PUBLIC_READ_CACHE_TTL_MS,
    maxSize: PUBLIC_READ_CACHE_MAX_SIZE,
  });

  constructor(
    readonly repository: IRepository &
      Pick<SubjectRepository, "readableRecordPaths">,
    private readonly services: IAuthorizationServices,
  ) {}

  invalidateSubjectRoleCache(subjectId: string) {
    cache.del(`subjects-to-roles:subject:${subjectId}`);
  }

  /**
   * Drops the cached revocation mark of a subject, so the next request reads
   * the one logout has just written instead of waiting for the entry to
   * expire.
   */
  invalidateSubjectRevocationCache(subjectId: string) {
    cache.del(`subject:tokens-valid-after:${subjectId}`);
  }

  /**
   * Resolves the subject of an access token. A refresh token, or a token
   * signed before its subject last logged out, is refused. A token whose
   * subject no longer exists still resolves to its id, which holds no role.
   * Route billing resolves the subject it charges through this as well.
   */
  async getSubjectId(authorization: string, requireCurrent = false) {
    const decoded = await verifyJwt(authorization, RBAC_JWT_SECRET as string, {
      type: "access",
    });
    const subjectId = decoded.subject?.["id"];
    if (typeof subjectId !== "string" || !subjectId) {
      throw new Error("Authentication error. No subject provided in the token");
    }

    const tokensValidAfter = await this.getSubjectTokensValidAfter(
      subjectId,
      requireCurrent,
    );

    if (
      isRbacSubjectTokenRevoked({
        subject: { tokensValidAfter },
        issuedAt: decoded.iat,
      })
    ) {
      throw new Error("Authentication error. Token revoked");
    }

    return subjectId;
  }

  protected async getSubjectTokensValidAfter(
    subjectId: string,
    requireCurrent = false,
  ) {
    const cacheKey = `subject:tokens-valid-after:${subjectId}`;
    const cached =
      !requireCurrent &&
      (await cache.getAsync<{ tokensValidAfter: Date | null }>(cacheKey));

    if (cached) {
      return cached.tokensValidAfter;
    }

    const subject: ISubject | undefined =
      await this.repository.findFirstByField("id", subjectId);
    if (requireCurrent && !subject) {
      throw new Error("Authentication error. Subject not found");
    }
    const tokensValidAfter = subject?.tokensValidAfter ?? null;

    if (!requireCurrent) cache.set(cacheKey, { tokensValidAfter });

    return tokensValidAfter;
  }

  protected async getSubjectRoleIds(subjectId: string, fresh = false) {
    const cacheKey = `subjects-to-roles:subject:${subjectId}`;
    const cachedRoleIds = !fresh && (await cache.getAsync<string[]>(cacheKey));

    if (cachedRoleIds) {
      return cachedRoleIds;
    }

    const subjectsToRoles = await this.services.subjectsToRoles
      .find({
        params: {
          filters: {
            and: [
              {
                column: "subjectId",
                method: "eq",
                value: subjectId,
              },
            ],
          },
        },
      })
      .catch(() => undefined);

    const roleIds = Array.isArray(subjectsToRoles)
      ? Array.from(
          new Set(
            subjectsToRoles
              .map((item) => item.roleId)
              .filter((roleId): roleId is string => typeof roleId === "string"),
          ),
        )
      : [];

    if (!fresh) cache.set(cacheKey, roleIds);

    return roleIds;
  }

  protected async getRoleIdsByPermissionId(permissionId?: string) {
    if (!permissionId) {
      return [];
    }

    const rolesToPermissions = await this.services.rolesToPermissions.find({
      params: {
        filters: {
          and: [
            {
              column: "permissionId",
              method: "eq",
              value: permissionId,
            },
          ],
        },
      },
    });

    return Array.from(
      new Set(
        rolesToPermissions
          .map((roleToPermission) => roleToPermission.roleId)
          .filter((roleId): roleId is string => typeof roleId === "string"),
      ),
    );
  }

  /** Check the live wildcard assignment without accepting a grant for one record. */
  async hasRootPermission(subjectId: string): Promise<boolean> {
    const root = await this.services.permission.resolveRootPermission("HTTP");
    if (!root) {
      return false;
    }
    const roles = new Set(await this.getSubjectRoleIds(subjectId, true));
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

    const path = normalizeRoutePath(props.permission.route);
    if (operatorOnlyOperations.matches(path, props.permission.method)) {
      throw new Error(
        "Permission error. This operation requires the operator credential. Use the current Subject operation",
      );
    }

    const record = isRecordRoute(path);
    const administrative = isAdministrativeRoute(path, props.permission.method);
    const fresh = administrative || record || isRecordCollection(path);
    const recordRead =
      record &&
      props.permission.type === "HTTP" &&
      props.permission.method === "GET";
    const subjectRead = recordRead && path.startsWith(subjectRoute + "/");
    let subjectId: string | undefined = undefined;
    const authorization = props.authorization.value;

    if (authorization) {
      subjectId = await this.getSubjectId(
        authorization,
        administrative || subjectRead,
      );
      // Guest sessions can read their own Subject before they have any Role.
      if (
        subjectRead &&
        path.replace(/\/$/, "") === subjectRoute + "/" + subjectId
      ) {
        return { ok: true, public: false };
      }
    }

    const permissionResolutionCacheKey = [
      "permission-resolution",
      props.permission.type,
      props.permission.method,
      props.permission.route,
    ].join(":");

    const context = consistencyContext.getStore();
    // Untracked callers and transactions must always read their own data.
    const trackedGuestRead =
      fresh &&
      !subjectId &&
      props.permission.method === "GET" &&
      context?.complete &&
      !context.database;
    type Resolution = Awaited<ReturnType<PermissionService["resolveByRoute"]>>;
    let permissionResolution: Resolution | undefined;
    let permissionRoles: string[] | undefined;
    if (trackedGuestRead) {
      // The consistency runtime covers only the incoming, credential-free GET.
      // Nested operations and lists must check PostgreSQL generations.
      permissionResolution =
        recordRead &&
        context.allowPublicCache === path &&
        context.isCurrent?.() !== false
          ? this.publicReads.get<Resolution>(permissionResolutionCacheKey)
          : await this.publicReads.getAsync<Resolution>(
              permissionResolutionCacheKey,
            );
      if (permissionResolution) {
        permissionRoles = [];
      }
    } else if (!fresh) {
      permissionResolution = await cache.getAsync<Resolution>(
        permissionResolutionCacheKey,
      );
    }

    if (!permissionResolution) {
      permissionResolution = await this.services.permission.resolveByRoute({
        permission: {
          method: props.permission.method,
          route: props.permission.route,
          type: props.permission.type,
        },
      });

      if (permissionResolution && !fresh) {
        cache.set(permissionResolutionCacheKey, permissionResolution);
      }
      if (trackedGuestRead && permissionResolution.permission) {
        permissionRoles = await this.getRoleIdsByPermissionId(
          permissionResolution.permission.id,
        );
        if (
          !permissionRoles.length &&
          context.complete &&
          context.isCurrent?.() !== false &&
          context.resources.has(permissionResource) &&
          context.resources.has(roleGrantResource) &&
          context.dependencies.size
        ) {
          this.publicReads.set(
            permissionResolutionCacheKey,
            permissionResolution,
          );
        }
      }
    }

    const decision = await this.decide(
      props.permission,
      subjectId,
      permissionResolution,
      { fresh, permissionRoles, recordRead },
    );
    if (!decision) {
      throw new Error(
        `Permission error. You do not have access to this resource: ${JSON.stringify(props.permission)}`,
      );
    }
    return decision;
  }

  /** For streams the caller already identified. Never reuse a route mask or an old role. */
  async canReadExact(
    subjectId: string,
    route: string,
    method: string,
    allowRoot = false,
  ) {
    if (method !== "GET" && method !== "HEAD") {
      return false;
    }
    const permission = { type: "HTTP" as const, method, route };
    const resolution = await this.services.permission.resolveByRoute({
      permission,
      exactOnly: true,
    });
    if (!resolution.permission) {
      return false;
    }
    const decision = await this.decide(
      permission,
      subjectId,
      allowRoot ? resolution : { ...resolution, rootPermission: undefined },
      { fresh: true, requireRole: true },
    );
    return Boolean(decision);
  }

  /** Resolve the concrete record for a caller already identified by a Subject operation. */
  async canReadRecord(subjectId: string | undefined, route: string) {
    return (await this.canReadRecords(subjectId, [route])).has(
      normalizeRoutePath(route).replace(/\/$/, ""),
    );
  }

  /** Batch exact GET authorization. No path masks or stale role assignments. */
  async canReadRecords(
    subjectId: string | undefined,
    routes: readonly string[],
  ) {
    const paths = [
      ...new Set(
        routes
          .map((route) => normalizeRoutePath(route).replace(/\/$/, ""))
          .filter(isRecordRoute),
      ),
    ];
    if (!paths.length) {
      return new Set<string>();
    }
    return this.repository.readableRecordPaths(subjectId, paths);
  }

  protected async decide(
    requested: IExecuteProps["permission"],
    subjectId: string | undefined,
    resolution: Awaited<ReturnType<PermissionService["resolveByRoute"]>>,
    {
      fresh,
      recordRead,
      requireRole,
      permissionRoles: loadedRoles,
    }: {
      fresh: boolean;
      recordRead?: boolean;
      requireRole?: boolean;
      permissionRoles?: string[];
    },
  ) {
    const { permission, rootPermission } = resolution;
    const permissionRoles =
      loadedRoles ?? (await this.getRoleIdsByPermissionId(permission?.id));
    if (permission && !permissionRoles.length) {
      if (requireRole) {
        return;
      }
      // Registered GETs resolve only a concrete UUID grant. Legacy role-less
      // permissions still need the operation policy on lists and custom routes.
      if (
        !isAdministrativeRoute(
          normalizeRoutePath(requested.route),
          requested.method,
        ) &&
        (recordRead ||
          !(await this.services.permission.isSensitiveRoute(
            requested.route,
            requested.method,
            permission.path,
          )))
      ) {
        return { ok: true, public: true };
      }
    }
    if (!subjectId) {
      return;
    }
    const roles = new Set(await this.getSubjectRoleIds(subjectId, fresh));
    if (permissionRoles.some((id) => roles.has(id))) {
      return { ok: true, public: false };
    }
    if (rootPermission && (await this.hasRootRole(rootPermission.id, roles))) {
      return { ok: true, public: false };
    }
    return;
  }
}
