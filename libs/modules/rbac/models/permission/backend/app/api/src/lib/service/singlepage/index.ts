import {
  protectedTextWidgetVariant,
  publicationPrivateMaterialVariant,
} from "@sps/website-builder/models/widget/sdk/model";
import { privateArticleWidgetPlacementVariant } from "@sps/blog/relations/articles-to-website-builder-module-widgets/sdk/model";
import { privatePublicationFileVariant } from "@sps/file-storage/models/file/sdk/model";
import { route as chats } from "@sps/social/models/chat/sdk/model";
import { createModule } from "../module";
import { createModules } from "@sps/rbac/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  CRUDService,
  isAdministrativeRoute,
  isAdminRecordCollection,
  isRecordRoute,
} from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/models/permission/backend/repository/database";
import {
  RouteMatcher,
  isExactResourceGrant,
  UUID_VALUE_REGEX,
  createMemoryCache,
  normalizeRoutePath,
} from "@sps/shared-utils";
import { match } from "path-to-regexp";
import { type IModel as IPermissionsToBillingModuleCurrencies } from "@sps/rbac/relations/permissions-to-billing-module-currencies/sdk/model";
import {
  providerIdentityAdminDeletePermissionPath,
  providerIdentityAdminDeleteRoute,
  relationAdminListRoute,
  sensitiveRoutes,
} from "./sensitive-routes";

const cache = createMemoryCache({ ttlMs: 30_000, maxSize: 10_000 });
const matcherCache = new Map<string, ReturnType<typeof match>>();
const sensitiveRoutesMatcher = new RouteMatcher(sensitiveRoutes);
const relationAdminListMatcher = new RouteMatcher([relationAdminListRoute]);
const providerIdentityAdminDeleteMatcher = new RouteMatcher([
  providerIdentityAdminDeleteRoute,
]);

export type IResolveByRouteProps = {
  permission: {
    route: string;
    method: string;
    type: string;
  };
  includeBillingRequirements?: boolean;
  exactOnly?: boolean;
};

export type IResolveByRouteResult = {
  permission?: (typeof Table)["$inferSelect"];
  rootPermission?: (typeof Table)["$inferSelect"];
  permissionsToBillingModuleCurrencies: IPermissionsToBillingModuleCurrencies[];
};

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  get module() {
    return this.appAssembly.getOrCreate(createModule);
  }

  /** Only the initial grant. All subsequent reads use the stored Permission. */
  startsPublic(row: { variant?: unknown; privateDigest?: unknown }) {
    return (
      !row.privateDigest &&
      row.variant !== privateArticleWidgetPlacementVariant &&
      row.variant !== protectedTextWidgetVariant &&
      row.variant !== publicationPrivateMaterialVariant &&
      row.variant !== privatePublicationFileVariant
    );
  }

  invalidateRouteResolutionCache() {
    cache.clear();
    matcherCache.clear();
  }

  /**
   * Whether a route stays closed to a caller holding no role, even when the
   * permission row it resolves to has no role attached (issue #270).
   *
   * Public rather than protected because the is-authorized service asks across
   * a class boundary; async so a project can back its own policy with a read.
   * This is the documented seam: override it in the `startup` subclass to
   * widen the list, or to re-open a route the project deliberately serves to
   * anonymous callers.
   */
  async isSensitiveRoute(
    route: string,
    method: string,
    permissionPath?: string,
  ): Promise<boolean> {
    const path = normalizeRoutePath(route).replace(/\/$/, "");
    if (isAdminRecordCollection(path) || isAdministrativeRoute(path, method)) {
      return true;
    }
    if (
      ["GET", "HEAD"].includes(method.toUpperCase()) &&
      permissionPath === path &&
      isExactResourceGrant(chats, path)
    ) {
      return false;
    }
    return sensitiveRoutesMatcher.matches(path, method);
  }

  protected async getTemplatePermissions(props: {
    method: string;
    type: string;
  }) {
    const cacheKey = `permissions:templates:${props.type}:${props.method.toUpperCase()}`;
    let permissions =
      await cache.getAsync<(typeof Table)["$inferSelect"][]>(cacheKey);

    if (!permissions) {
      permissions = await this.find({
        params: {
          filters: {
            and: [
              { column: "type", method: "eq", value: props.type },
              {
                column: "method",
                method: "eq",
                value: props.method.toUpperCase(),
              },
              { column: "path", method: "like", value: "[" },
            ],
          },
        },
      });
      cache.set(cacheKey, permissions);
    }

    return permissions;
  }

  protected findTemplatePermissionByRoute(props: {
    permissions: (typeof Table)["$inferSelect"][];
    route: string;
    method: string;
    type: string;
  }) {
    const { permissions, route, method, type } = props;

    for (const permission of permissions) {
      if (!permission.path) {
        continue;
      }

      if (
        permission.method.toUpperCase() !== method.toUpperCase() ||
        permission.type !== type ||
        !permission.path.includes("[")
      ) {
        continue;
      }

      const matcherCacheKey = permission.path;
      let matcher = matcherCache.get(matcherCacheKey);

      if (!matcher) {
        const template = permission.path.replace(
          /\[(.+?)\]/g,
          (_, p1) => `:${p1.replace(/[.\-]/g, "_")}`,
        );

        matcher = match(template, {
          decode: decodeURIComponent,
          end: true,
        });

        matcherCache.set(matcherCacheKey, matcher);
      }

      if (matcher(route)) {
        return permission;
      }
    }

    return undefined;
  }

  protected async findExactPermission(props: {
    path: string;
    method: string;
    type: string;
  }) {
    const permissions = await this.find({
      params: {
        filters: {
          and: [
            { column: "type", method: "eq", value: props.type },
            {
              column: "method",
              method: "eq",
              value: props.method.toUpperCase(),
            },
            { column: "path", method: "eq", value: props.path },
          ],
        },
        limit: 2,
      },
    });

    return permissions[0];
  }

  protected async getPermissionBillingRequirements(permissionId: string) {
    const cacheKey = `permission:${permissionId}:billing-requirements`;
    let requirements =
      await cache.getAsync<IPermissionsToBillingModuleCurrencies[]>(cacheKey);

    if (!requirements) {
      const fetched =
        await this.module.permissionsToBillingModuleCurrencies.find({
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

      requirements = Array.isArray(fetched) ? fetched : [];
      cache.set(cacheKey, requirements);
    }

    return requirements;
  }

  protected async findRoutePermission({
    route,
    method,
    type,
  }: IResolveByRouteProps["permission"]) {
    const segments = route.split("/");
    if (segments.includes(":uuid")) {
      return undefined;
    }

    const exact = await this.findExactPermission({ path: route, method, type });
    if (exact) {
      return exact;
    }

    const permissions = await this.getTemplatePermissions({ method, type });
    const template = this.findTemplatePermissionByRoute({
      permissions,
      route,
      method,
      type,
    });
    if (template) {
      return template;
    }

    const uuidPath = segments
      .map((segment) => {
        return UUID_VALUE_REGEX.test(segment) ? ":uuid" : segment;
      })
      .join("/");
    if (uuidPath !== route) {
      return this.findExactPermission({ path: uuidPath, method, type });
    }
    return undefined;
  }

  async resolveRootPermission(type: string) {
    return this.findExactPermission({ path: "*", method: "*", type });
  }

  async resolveByRoute(
    props: IResolveByRouteProps,
  ): Promise<IResolveByRouteResult> {
    const { route, type } = props.permission;
    const method = props.permission.method.toUpperCase();
    const path = normalizeRoutePath(route).replace(/\/$/, "");
    let matchedPermission: IResolveByRouteResult["permission"];
    if (
      props.exactOnly ||
      relationAdminListMatcher.matches(path, method) ||
      (["GET", "HEAD"].includes(method) &&
        (isRecordRoute(path) || isAdminRecordCollection(path)))
    ) {
      matchedPermission = await this.findExactPermission({
        path,
        method,
        type,
      });
    } else if (providerIdentityAdminDeleteMatcher.matches(path, method)) {
      matchedPermission = await this.findExactPermission({
        path,
        method,
        type,
      });
      if (!matchedPermission) {
        matchedPermission = await this.findExactPermission({
          path: providerIdentityAdminDeletePermissionPath,
          method,
          type,
        });
      }
    } else {
      matchedPermission = await this.findRoutePermission({
        route,
        method,
        type,
      });
      if (!matchedPermission) {
        matchedPermission = await this.findExactPermission({
          path: "*",
          method,
          type,
        });
      }
    }
    const rootPermission = await this.resolveRootPermission(type);

    let permissionsToBillingModuleCurrencies;
    if (props.includeBillingRequirements && matchedPermission?.id) {
      permissionsToBillingModuleCurrencies =
        await this.getPermissionBillingRequirements(matchedPermission.id);
    } else {
      permissionsToBillingModuleCurrencies = [];
    }

    return {
      permission: matchedPermission,
      rootPermission,
      permissionsToBillingModuleCurrencies,
    };
  }
}
