import { createModule } from "../module";
import { createModules } from "@sps/rbac/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/models/permission/backend/repository/database";
import { UUID_VALUE_REGEX, normalizeRoutePath } from "@sps/shared-utils";
import { match } from "path-to-regexp";
import { type IModel as IPermissionsToBillingModuleCurrencies } from "@sps/rbac/relations/permissions-to-billing-module-currencies/sdk/model";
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

  protected async getTemplatePermissions(props: {
    method: string;
    type: string;
  }) {
    return this.find({
      params: {
        orderBy: { and: [{ column: "id", method: "asc" }] },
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
  }

  protected matchTemplate(
    path: string,
    route: string,
    validateTerminalId = true,
  ) {
    const routeSegments = route.split("/");
    const segments = path.split("/");
    const restParameterIndex = segments.findIndex((segment) =>
      segment.startsWith("[..."),
    );
    if (
      restParameterIndex !== -1 &&
      (restParameterIndex !== segments.length - 1 ||
        !/^\[\.\.\.[A-Za-z_][A-Za-z0-9_.-]*\]$/.test(
          segments[restParameterIndex],
        ))
    ) {
      return false;
    }
    if (
      segments.some(
        (segment, index) =>
          segment === ":uuid" &&
          !UUID_VALUE_REGEX.test(routeSegments[index] ?? ""),
      )
    ) {
      return false;
    }
    const template = path
      .replace(
        /\/\[\.\.\.([^/\]]+)\]$/,
        (_, parameter) => `/*${parameter.replace(/[.\-]/g, "_")}`,
      )
      .replace(
        /\[(.+?)\]/g,
        (_, parameter) => `:${parameter.replace(/[.\-]/g, "_")}`,
      );
    const matcher = match(template, { decode: false, end: true });
    const matched = matcher(route);
    if (!matched) {
      return false;
    }

    // A final identifier parameter denotes a concrete UUID. Earlier path
    // parameters can be ordinary strings (e.g. a store selector).
    const terminalId =
      validateTerminalId && path.match(/\[(?!\.\.\.)((?:[^/\]]+\.)?id)\]$/);
    if (terminalId) {
      const name = terminalId[1].replace(/[.\-]/g, "_");
      const value = matched.params[name];
      return typeof value === "string" && UUID_VALUE_REGEX.test(value);
    }
    return true;
  }

  protected async findFallbackPermission(props: {
    method: string;
    type: string;
    matchesTemplate: (path: string) => boolean;
    uuidPath?: string;
    trashCollection?: string;
  }) {
    const { method, type, matchesTemplate, uuidPath } = props;
    const permissions = await this.getTemplatePermissions({ method, type });
    const template = permissions.find(
      (permission) =>
        permission.type === type &&
        permission.method.toUpperCase() === method.toUpperCase() &&
        permission.path.includes("[") &&
        (!props.trashCollection ||
          permission.path.startsWith(props.trashCollection + "/")) &&
        matchesTemplate(permission.path),
    );
    if (template) {
      return template;
    }
    if (uuidPath) {
      const uuid = await this.findExactPermission({
        path: uuidPath,
        method,
        type,
      });
      if (uuid) {
        return uuid;
      }
    }
    // A broad method grant predating the trash resource cannot authorize
    // permanent removal. Root permissions are resolved independently.
    if (props.trashCollection) return undefined;
    return this.findExactPermission({ path: "*", method, type });
  }

  /** Resolve the fallback shared by UUIDs of one collection for a batched read. */
  async resolveCollectionReadFallback(collection: string) {
    return this.findFallbackPermission({
      method: "GET",
      type: "HTTP",
      matchesTemplate: (path) => {
        const prefix = path.match(/^(.*)\/\[(?!\.\.\.)[^/\]]+\]$/);
        return Boolean(
          prefix && this.matchTemplate(prefix[1], collection, false),
        );
      },
      uuidPath: `${collection}/:uuid`,
      trashCollection: collection.endsWith("/trash") ? collection : undefined,
    });
  }

  protected async findExactPermission(props: {
    path: string;
    method: string;
    type: string;
    deleted?: "only";
  }) {
    const permissions = await this.find({
      params: {
        deleted: props.deleted,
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
    const fetched = await this.module.permissionsToBillingModuleCurrencies.find(
      {
        params: {
          filters: {
            and: [
              { column: "permissionId", method: "eq", value: permissionId },
            ],
          },
        },
      },
    );
    return Array.isArray(fetched) ? fetched : [];
  }

  protected async findRoutePermission({
    route,
    method,
    type,
  }: IResolveByRouteProps["permission"]) {
    const uuidPath = route
      .split("/")
      .map((segment) => (UUID_VALUE_REGEX.test(segment) ? ":uuid" : segment))
      .join("/");
    return this.findFallbackPermission({
      method,
      type,
      matchesTemplate: (path) => this.matchTemplate(path, route),
      trashCollection: route.match(/^(.+\/trash)(?:\/|$)/)?.[1],
      uuidPath: uuidPath === route ? undefined : uuidPath,
    });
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
    const literalMask = path
      .split("/")
      .some((segment) => segment === ":uuid" || /^\[[^/]+\]$/.test(segment));
    let matchedPermission: IResolveByRouteResult["permission"];
    if (!literalMask) {
      matchedPermission = await this.findExactPermission({
        path,
        method,
        type,
      });
    }
    if (!literalMask && !matchedPermission && !props.exactOnly) {
      // A revoked exact grant must still mask a wider public template.
      const revoked = await this.findExactPermission({
        path,
        method,
        type,
        deleted: "only",
      });
      if (!revoked) {
        matchedPermission = await this.findRoutePermission({
          route: path,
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
