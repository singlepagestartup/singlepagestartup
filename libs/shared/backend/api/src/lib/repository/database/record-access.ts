import { AsyncLocalStorage } from "node:async_hooks";
import type { Context } from "hono";
import type { SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import { UUID_VALUE_REGEX, isContentCollection } from "@sps/shared-utils";

export interface IRecordAccess {
  create(route: string, record: Record<string, unknown>): Promise<void>;
  remove(path: string): Promise<void>;
  visibility(
    c?: Context,
  ): Promise<(route: string, id: PgColumn) => SQL | undefined>;
}

const routes = new Set<string>();
const scope = new AsyncLocalStorage<{
  required: boolean;
  predicate: Awaited<ReturnType<IRecordAccess["visibility"]>>;
}>();
let access: IRecordAccess | undefined;

export function configureRecordAccess(provider: IRecordAccess) {
  access = provider;
}

export function registerRecordRoute(route: string) {
  routes.add(route);
}

export function isRecordRoute(path: string) {
  const clean = path.replace(/\/$/, "");
  const end = clean.lastIndexOf("/");
  return (
    isRecordCollection(clean.slice(0, end)) &&
    UUID_VALUE_REGEX.test(clean.slice(end + 1))
  );
}

export function isRecordCollection(path: string) {
  const route = path.replace(/\/(?:count\/?)?$/, "");
  return routes.has(route) || isContentCollection(route);
}

export function recordAccess() {
  if (!access)
    throw new Error("Configuration error. Record access provider is missing");
  return access;
}

export async function withRecordReadScope<T>(
  route: string,
  c: Context | undefined,
  operation: () => Promise<T>,
  required = !c,
): Promise<T> {
  if (!routes.has(route))
    throw new Error("Configuration error. Unknown record collection");
  return scope.run(
    { required, predicate: await recordAccess().visibility(c) },
    operation,
  );
}

export function recordReadScope(route: string | undefined, id: PgColumn) {
  return route ? scope.getStore()?.predicate(route, id) : undefined;
}

export function recordReadRequired() {
  return scope.getStore()?.required === true;
}
