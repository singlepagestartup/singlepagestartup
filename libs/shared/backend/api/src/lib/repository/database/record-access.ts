import { registerEndpointModel } from "./visibility";
import { AsyncLocalStorage } from "node:async_hooks";
import type { Context } from "hono";
import type { IParseQueryMiddlewareGeneric } from "../../middleware";
import type { FindServiceProps } from "../../services/interfaces";
import type { SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import type { IRepositoryConfiguration } from "../../configuration";
import {
  defaultAppAssembly,
  parentAppAssembly,
  type IAppAssembly,
} from "../../app/bootstrap";
import { RBAC_PUBLIC_CONTEXT_KEY, UUID_VALUE_REGEX } from "@sps/shared-utils";
import { consistencyContext, publicReadAuthorized } from "./context";

export interface IRecordAccess {
  create(route: string, record: Record<string, unknown>): Promise<void>;
  remove(path: string): Promise<void>;
  lifecycle?(
    action: "delete" | "restore" | "destroy",
    route: string,
    row: Record<string, any>,
  ): Promise<void>;
  visibility(
    c: Context | undefined,
    route: string,
  ): Promise<
    (route: string, id: PgColumn) => SQL | undefined | Promise<SQL | undefined>
  >;
}

const routes = new Set<string>();
const tables = new Map<string, IRepositoryConfiguration["Table"]>();
export function recordTableForRoute(route: string) {
  return tables.get(route);
}
const collections = new WeakMap<IRepositoryConfiguration, string>();
const creation = new AsyncLocalStorage<{
  route: string;
  publicRead: boolean;
}>();
const scope = new AsyncLocalStorage<{
  required: boolean;
  visibility: () => ReturnType<IRecordAccess["visibility"]>;
}>();

function createRecordAccessBinding(): { provider?: IRecordAccess } {
  return {};
}

export function configureRecordAccess(
  provider: IRecordAccess,
  assembly: IAppAssembly = defaultAppAssembly,
) {
  assembly.getOrCreate(createRecordAccessBinding).provider = provider;
}

/** A mounted CRUD resource is private unless its owner issues a grant. */
export function registerRecordRoute(
  route: string,
  config?: IRepositoryConfiguration,
) {
  if (config) {
    if (config.recordRoute && config.recordRoute !== route) {
      throw new Error(
        "Configuration error. Record route mismatch for " + route,
      );
    }
    collections.set(config, route);
    if (config.Table) {
      tables.set(route, config.Table);
      if (config.seed?.type === "model") {
        registerEndpointModel(
          config.seed.module,
          config.seed.name,
          config.Table,
        );
      }
    }
  }
  routes.add(route);
}

export function recordRouteFor(config?: IRepositoryConfiguration) {
  return config?.recordRoute ?? (config && collections.get(config));
}

/** A form controls only its own collection, never incidental writes in other repositories. */
export function withRecordCreationScope<T>(
  route: string,
  publicRead: boolean,
  operation: () => Promise<T>,
) {
  if (!routes.has(route))
    throw new Error("Validation error. Unknown record collection");
  return creation.run({ route, publicRead }, operation);
}

export function recordCreationRouteFor(config?: IRepositoryConfiguration) {
  const choice = creation.getStore();
  if (!choice || choice.route !== recordRouteFor(config)) {
    return config?.recordRoute;
  }
  return choice.publicRead ? choice.route : undefined;
}

/** Only a private grant on the actual trash resource can expose archived rows. */
export function deletedRecordRead(c: Context, route?: string): boolean {
  if (
    typeof c.req?.query === "function" &&
    c.req.query("deleted") !== undefined
  ) {
    throw new Error(
      "Permission error. Read deleted records through the trash resource",
    );
  }
  const path = c.req?.path?.replace(/\/$/, "");
  const trash = route && route + "/trash";
  if (!trash || (path !== trash && !path?.startsWith(trash + "/")))
    return false;
  if (c.get(RBAC_PUBLIC_CONTEXT_KEY) !== false) {
    throw new Error("Permission error. Missing private record grant");
  }
  c.header("Cache-Control", "private, no-store");
  const context = consistencyContext.getStore();
  if (context) context.queryTag = undefined;
  return true;
}

export function recordCollectionQuery(
  c: Context<IParseQueryMiddlewareGeneric>,
  route?: string,
): { deleted: boolean; params: NonNullable<FindServiceProps["params"]> } {
  const deleted = deletedRecordRead(c, route);
  const params: NonNullable<FindServiceProps["params"]> = {
    ...c.var.parsedQuery,
  };
  if (deleted) params.deleted = "only";
  else delete params.deleted;
  return { deleted, params };
}

export function isRecordCreationRoute(route: string) {
  return routes.has(route);
}

export function isRecordRoute(path: string) {
  const clean = path.replace(/\/$/, "");
  const end = clean.lastIndexOf("/");
  return (
    routes.has(clean.slice(0, end)) &&
    UUID_VALUE_REGEX.test(clean.slice(end + 1))
  );
}

export function isRecordCollection(path: string) {
  const route = path.replace(/\/(?:count\/?)?$/, "");
  return routes.has(route);
}

export function optionalRecordAccess(
  assembly: IAppAssembly = defaultAppAssembly,
): IRecordAccess | undefined {
  const { provider } = assembly.getOrCreate(createRecordAccessBinding);
  if (provider) {
    return provider;
  }
  const parent = assembly[parentAppAssembly];
  return parent ? optionalRecordAccess(parent) : undefined;
}

// Only after authorization and the successful write. Grant maintenance must
// see every assignment, even when the actor cannot list the RBAC tables.
export function notifyRecordLifecycle(
  assembly: IAppAssembly | undefined,
  action: "delete" | "restore" | "destroy",
  route: string,
  row: Record<string, unknown>,
) {
  return scope.exit(() =>
    optionalRecordAccess(assembly)?.lifecycle?.(action, route, row),
  );
}

export function recordAccess(
  assembly: IAppAssembly = defaultAppAssembly,
): IRecordAccess {
  const provider = optionalRecordAccess(assembly);
  if (!provider)
    throw new Error("Configuration error. Record access provider is missing");
  return provider;
}

export async function withRecordReadScope<T>(
  route: string,
  c: Context | undefined,
  operation: () => Promise<T>,
  required = !c,
  assembly?: IAppAssembly,
): Promise<T> {
  if (!routes.has(route))
    throw new Error("Configuration error. Unknown record collection");
  const context = consistencyContext.getStore();
  const path = c?.req?.path?.replace(/\/$/, "");
  const metadata =
    !required &&
    (path === route + "/count" || (context?.queryTag && path === route));
  const provider = recordAccess(assembly);
  let pending: ReturnType<IRecordAccess["visibility"]> | undefined;
  const visibility = () =>
    (pending ??= scope.exit(() => provider.visibility(c, route)));

  // A browser find() owns one ref for its list AND hydrated details. It still
  // needs grant changes. Server readers tag each detail independently.
  if (!metadata) await visibility();
  return scope.run({ required, visibility }, operation);
}

/** Call only after the owner has filtered records and selected guest fields.
 * The transport still requires registration of the data and permission reads.
 */
export function approveGuestMetadata(c: Context) {
  const context = consistencyContext.getStore();
  if (context?.queryTag && publicReadAuthorized(c)) {
    context.publicMetadata = true;
  }
}

export async function recordReadScope(route: string | undefined, id: PgColumn) {
  const read = scope.getStore();
  if (!route || !read) return;
  return (await read.visibility())(route, id);
}

export function recordReadRequired() {
  return scope.getStore()?.required === true;
}
