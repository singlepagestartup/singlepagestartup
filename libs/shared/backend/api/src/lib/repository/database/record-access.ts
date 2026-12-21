import { AsyncLocalStorage } from "node:async_hooks";
import type { Context } from "hono";
import type { SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import type { IRepositoryConfiguration } from "../../configuration";
import {
  defaultAppAssembly,
  parentAppAssembly,
  type IAppAssembly,
} from "../../app/bootstrap";
import { UUID_VALUE_REGEX } from "@sps/shared-utils";
import { consistencyContext } from "./context";

export interface IRecordAccess {
  create(route: string, record: Record<string, unknown>): Promise<void>;
  remove(path: string): Promise<void>;
  visibility(
    c: Context | undefined,
    route: string,
  ): Promise<(route: string, id: PgColumn) => SQL | undefined>;
}

const routes = new Set<string>();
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

/** The ordinary HTTP operations of a registered record collection. */
export function isRecordOperation(path: string, method: string) {
  const clean = path.replace(/\/$/, "");
  const verb = method.toUpperCase();
  if (verb === "GET" || verb === "HEAD") {
    return isRecordCollection(clean) || isRecordRoute(clean);
  }
  if (verb === "POST") {
    return (
      routes.has(clean) ||
      routes.has(clean.replace(/\/(?:bulk|find-or-create)$/, ""))
    );
  }
  if (verb === "PATCH") {
    return (
      isRecordRoute(clean) ||
      (clean.endsWith("/bulk") && routes.has(clean.slice(0, -5)))
    );
  }
  return verb === "DELETE" && isRecordRoute(clean);
}

export function recordAccess(
  assembly: IAppAssembly = defaultAppAssembly,
): IRecordAccess {
  const { provider } = assembly.getOrCreate(createRecordAccessBinding);
  if (provider) {
    return provider;
  }
  const parent = assembly[parentAppAssembly];
  if (parent) {
    return recordAccess(parent);
  }
  throw new Error("Configuration error. Record access provider is missing");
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
  const data = await scope.run({ required, visibility }, operation);
  if (metadata && !pending && context?.publicCollection === "authorized")
    context.publicCollection = "metadata";
  return data;
}

export async function recordReadScope(route: string | undefined, id: PgColumn) {
  const read = scope.getStore();
  if (!route || !read) return;
  return (await read.visibility())(route, id);
}

export function recordReadRequired() {
  return scope.getStore()?.required === true;
}
