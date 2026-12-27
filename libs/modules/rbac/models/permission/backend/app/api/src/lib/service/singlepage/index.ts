import type { Repository } from "../../repository";
import { createModule } from "../module";
import { createModules } from "@sps/rbac/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/models/permission/backend/repository/database";
import {
  UUID_VALUE_REGEX,
  normalizeRoutePath,
  privateRecordResource,
} from "@sps/shared-utils";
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

type RoutePermission = NonNullable<IResolveByRouteResult["permission"]>;
interface IRouteCandidates {
  templates: RoutePermission[];
  exact: Map<string, RoutePermission>;
  revoked: Set<string>;
}

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  // Archived restrictions prevent a permission from silently becoming public.
  restrictionHistory(alias: string) {
    return this.selectProjection(alias, undefined, true);
  }

  storedReads(paths: string[]) {
    return this.repository.storedReads(paths);
  }

  declare repository: Repository;

  lockForGrantRemoval(permissionId: string) {
    return this.repository.lockForGrantRemoval(permissionId);
  }
  async ensureRecordReads(paths: readonly string[], lock = false) {
    const distinct = [...new Set(paths)].sort();
    if (!distinct.length) return [];
    await this.repository.insertMissing(
      distinct.map((path) => ({ type: "HTTP", method: "GET", path })),
    );
    if (!lock) return [];
    const rows = await this.repository.lockReads(distinct);
    if (rows.length !== distinct.length)
      throw new Error(
        "Conflict error. Record permission was removed during grant",
      );
    return rows;
  }

  removeRecordPermissions(paths: readonly string[]) {
    return this.repository.deleteReads(paths);
  }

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
    privateResource?: string;
    candidates?: IRouteCandidates;
  }) {
    const { method, type, matchesTemplate, uuidPath } = props;
    const permissions =
      props.candidates?.templates ??
      (await this.getTemplatePermissions({ method, type }));
    const template = permissions.find(
      (permission) =>
        permission.type === type &&
        permission.method.toUpperCase() === method.toUpperCase() &&
        permission.path.includes("[") &&
        (!props.privateResource ||
          permission.path.startsWith(props.privateResource + "/")) &&
        matchesTemplate(permission.path),
    );
    if (template) {
      return template;
    }
    if (uuidPath) {
      const uuid = props.candidates
        ? props.candidates.exact.get(uuidPath)
        : await this.findExactPermission({
            path: uuidPath,
            method,
            type,
          });
      if (uuid) {
        return uuid;
      }
    }
    // Broad grants cannot authorize a lifecycle operation.
    // Root permissions are resolved independently.
    if (props.privateResource) return undefined;
    return props.candidates
      ? props.candidates.exact.get("*")
      : this.findExactPermission({ path: "*", method, type });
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
      privateResource: privateRecordResource(collection),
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

  protected async findRoutePermission(
    { route, method, type }: IResolveByRouteProps["permission"],
    candidates?: IRouteCandidates,
  ) {
    const uuidPath = route
      .split("/")
      .map((segment) => (UUID_VALUE_REGEX.test(segment) ? ":uuid" : segment))
      .join("/");
    return this.findFallbackPermission({
      candidates,
      method,
      type,
      matchesTemplate: (path) => this.matchTemplate(path, route),
      privateResource: privateRecordResource(route),
      uuidPath: uuidPath === route ? undefined : uuidPath,
    });
  }

  async resolveRootPermission(type: string) {
    return this.findExactPermission({ path: "*", method: "*", type });
  }

  async resolveHttpActions(
    actions: readonly IResolveByRouteProps["permission"][],
  ) {
    const methods = new Set(actions.map((row) => row.method.toUpperCase()));
    const lookup = new Map<string, IRouteCandidates>();
    const root = await this.resolveRootPermission("HTTP");
    for (const method of methods) {
      const paths = new Set<string>(["*"]);
      for (const row of actions) {
        if (row.type !== "HTTP") {
          throw new Error("Validation error. Expected HTTP routes");
        }
        if (row.method.toUpperCase() === method) {
          const path = normalizeRoutePath(row.route).replace(/\/$/, "");
          paths.add(path);
          paths.add(
            path
              .split("/")
              .map((segment) =>
                UUID_VALUE_REGEX.test(segment) ? ":uuid" : segment,
              )
              .join("/"),
          );
        }
      }
      const filters = {
        and: [
          { column: "type", method: "eq" as const, value: "HTTP" },
          { column: "method", method: "eq" as const, value: method },
          { column: "path", method: "inArray" as const, value: [...paths] },
        ],
      };
      const [templates, exact, revoked] = await Promise.all([
        this.getTemplatePermissions({ method, type: "HTTP" }),
        this.find({ params: { filters } }),
        this.find({ params: { filters, deleted: "only" } }),
      ]);
      lookup.set(method, {
        templates,
        exact: new Map(exact.map((row) => [row.path, row])),
        revoked: new Set(revoked.map((row) => row.path)),
      });
    }
    return Promise.all(
      actions.map((permission) =>
        this.resolveByRoute(
          { permission },
          lookup.get(permission.method.toUpperCase()),
          root,
        ),
      ),
    );
  }

  async resolveByRoute(
    props: IResolveByRouteProps,
    candidates?: IRouteCandidates,
    root?: IResolveByRouteResult["rootPermission"],
  ): Promise<IResolveByRouteResult> {
    const { route, type } = props.permission;
    const method = props.permission.method.toUpperCase();
    const path = normalizeRoutePath(route).replace(/\/$/, "");
    const literalMask = path
      .split("/")
      .some((segment) => segment === ":uuid" || /^\[[^/]+\]$/.test(segment));
    let matchedPermission: IResolveByRouteResult["permission"];
    if (!literalMask) {
      matchedPermission = candidates
        ? candidates.exact.get(path)
        : await this.findExactPermission({
            path,
            method,
            type,
          });
    }
    if (!literalMask && !matchedPermission && !props.exactOnly) {
      // A revoked exact grant must still mask a wider public template.
      const revoked = candidates
        ? candidates.revoked.has(path)
        : await this.findExactPermission({
            path,
            method,
            type,
            deleted: "only",
          });
      if (!revoked) {
        matchedPermission = await this.findRoutePermission(
          {
            route: path,
            method,
            type,
          },
          candidates,
        );
      }
    }
    const rootPermission = candidates
      ? root
      : await this.resolveRootPermission(type);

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
