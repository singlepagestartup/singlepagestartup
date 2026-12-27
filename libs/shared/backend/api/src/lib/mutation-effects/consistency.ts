import { createHash } from "node:crypto";
import type { Context } from "hono";
import { recipientSockets, type ISocketPrincipal } from "./recipient-sockets";
import {
  authorization,
  readRbacSecret,
  rbacSecretMatches,
} from "@sps/backend-utils";
import { ConsistencyStore } from "@sps/providers-db/consistency";
import { Provider as KVProvider } from "@sps/providers-kv";
import { createMiddleware } from "hono/factory";
import {
  CONSISTENCY_HEADER,
  CONSISTENCY_CACHE_NAMESPACE,
  CONSISTENCY_CACHE_PREFIX,
  KV_PROVIDER,
  HOST_SERVICE_REVALIDATION_SECRET,
  HTTP_CACHE_MAX_ENTRY_BYTES,
  MIDDLEWARE_HTTP_CACHE,
  PUBLIC_ASSET_REVISION_CONTEXT_KEY,
  PUBLIC_READ_CACHE_TTL_MS,
  PUBLIC_READ_CACHE_MAX_SIZE,
  RBAC_PUBLIC_CONTEXT_KEY,
  createMemoryCache,
  type IConsistencyMetadata,
  RouteMatcher,
  type IRouteRule,
  type IConsistencyDelivery,
} from "@sps/shared-utils";
import {
  consistencyContext,
  invalidateConsistencyMemory,
  compactDependencies,
  isGuestRequest,
  publicReadAuthorized,
  type IConsistencyReadContext,
} from "../repository/database/context";

export const consistencyAuth = (authorization: string) =>
  createHash("sha256")
    .update(authorization.replace(/^Bearer\s+/i, "").trim() || "anonymous")
    .digest("hex");
interface IConnection {
  send: (message: string) => void;
  close: () => void;
}
interface IClient {
  socket: IConnection;
  auth: string;
  authorization: string;
  refs: string[];
  cursor: string;
  epoch: string;
  heartbeat: number;
  busy: boolean;
}
interface IPublicResponse {
  immutable: string;
  metadata: IConsistencyMetadata;
}
interface IResponseRead {
  identity?: string;
  cached?: {
    metadata: IConsistencyMetadata;
    body: string;
    contentType: string;
    cacheControl: string | null;
    dependencies: Record<string, string>;
  };
  status?: Pick<IConsistencyMetadata, "epoch" | "cursor">;
  key?: string;
  immutable?: string;
  metadata?: IConsistencyMetadata;
}
interface IVersionBatch {
  keys: Set<string>;
  versions: Promise<Record<string, string>>;
}
function applyResponseCacheControl(c: Context) {
  const authorized = c.get(RBAC_PUBLIC_CONTEXT_KEY) !== undefined;
  const advertisesPublicCache = /\b(?:public|s-maxage)\b/i.test(
    c.res.headers.get("Cache-Control") ?? "",
  );
  if (
    c.res.headers.has("Set-Cookie") ||
    (authorized && !publicReadAuthorized(c)) ||
    (!isGuestRequest(c) && advertisesPublicCache)
  ) {
    c.header("Cache-Control", "private, no-store");
  } else if (authorized && !isPrivateResponse(c)) {
    // Permission changes must reach the API even if a handler requested an
    // HTTP cache lifetime. Consistency can reuse the verified response body.
    c.header("Cache-Control", "no-cache");
  }
}

function preventReuse(c: Context) {
  const isPrivate = /\bprivate\b/i.test(
    c.res.headers.get("Cache-Control") ?? "",
  );
  c.header("Cache-Control", isPrivate ? "private, no-store" : "no-store");
}

function isPrivateResponse(c: Context) {
  return /\b(?:private|no-store)\b/i.test(
    c.res.headers.get("Cache-Control") ?? "",
  );
}

export interface IConsistencyRuntimeProps {
  store?: ConsistencyStore;
  cache?: Pick<KVProvider, "get" | "set" | "delByPrefix">;
  verifyAuthorization: (
    authorization: string,
  ) => Promise<void | ISocketPrincipal>;
  invalidateTags?: (tags: string[]) => Promise<void>;
  publishLegacy?: (topics: string[]) => Promise<void>;
  publicReads?: boolean;
}

export function clearHttpResponseCache(
  cache: Pick<KVProvider, "delByPrefix"> = new KVProvider({
    type: KV_PROVIDER,
  }),
) {
  return cache.delByPrefix({ prefix: CONSISTENCY_CACHE_NAMESPACE });
}

export function createConsistencyRuntime(props: IConsistencyRuntimeProps) {
  const store = props.store || new ConsistencyStore();
  const cache = props.cache || new KVProvider({ type: KV_PROVIDER });
  const publicReads = props.publicReads ?? MIDDLEWARE_HTTP_CACHE === "true";
  const publicResponses = createMemoryCache({
    ttlMs: PUBLIC_READ_CACHE_TTL_MS,
    maxSize: PUBLIC_READ_CACHE_MAX_SIZE,
  });
  const responseReads = new WeakMap<IConsistencyReadContext, IResponseRead>();
  // Only HTTP cache validation shares a statement. Repository and transaction
  // reads keep their original connection and snapshot.
  let batch: IVersionBatch | undefined;
  const responseVersions = (keys: string[]) => {
    if (!batch || batch.keys.size + keys.length > 1024) {
      const requested = new Set<string>();
      const versions = new Promise<void>((ready) => setImmediate(ready)).then(
        () => {
          if (batch?.keys === requested) batch = undefined;
          return store.versions([...requested]);
        },
      );
      batch = { keys: requested, versions };
    }
    for (const key of keys) batch.keys.add(key);
    return batch.versions;
  };
  let deliveryEpoch: string | undefined;
  let caughtUpAt = 0;
  let revision = 0;
  const canReuse = () =>
    publicReads &&
    PUBLIC_READ_CACHE_TTL_MS > 0 &&
    !!timer &&
    !!caughtUpAt &&
    Date.now() - caughtUpAt < 3000;
  const clients = new Map<IConnection, IClient>();
  const coverage = new Map<string, Promise<boolean>>();
  let timer: ReturnType<typeof setInterval> | undefined;
  let busy = false;
  let pending = false;
  let lastError = "";
  let ticks = 0;
  let failures = 0;
  let retryAt = 0;
  let stopped = false;
  const unlisten: (() => Promise<void>)[] = [];
  const subscriptions = new WeakMap<IConnection, Promise<unknown>>();
  const subscriptionRevisions = new WeakMap<IConnection, number>();
  let legacyCursor: string | undefined;
  const queryRequests = new Map<string, number>();
  const metrics = {
    cacheHits: 0,
    cacheMisses: 0,
    snapshotCacheHits: 0,
    snapshotCacheMisses: 0,
    shadowMatches: 0,
    shadowMismatches: 0,
    shadowRaces: 0,
    dispatchFailures: 0,
    clientFailures: 0,
    deliveredRefs: 0,
  };
  async function disposable<T>(
    operation: () => Promise<T>,
  ): Promise<T | undefined> {
    let timeout: ReturnType<typeof setTimeout>;
    try {
      return await Promise.race([
        operation(),
        new Promise<undefined>((resolve) => {
          timeout = setTimeout(() => resolve(undefined), 150);
        }),
      ]);
    } catch {
      return undefined;
    } finally {
      clearTimeout(timeout!);
    }
  }
  function responseKey(c: Context) {
    const identity = JSON.stringify([
      c.req.method,
      c.req.url,
      c.req.header("Authorization"),
      c.req.header("Cookie"),
      c.req.header("X-RBAC-SECRET-KEY"),
      c.req.header("Accept-Language"),
      c.req.header("Accept"),
    ]);
    return createHash("sha256").update(identity).digest("hex");
  }
  // Only previously registered public bytes are candidates for the fast path.
  // The authorization middleware still checks the current request.
  async function preparePublicRead(
    c: Context,
    context: IConsistencyReadContext,
  ) {
    const identity = responseKey(c);
    const tag = context.queryTag;
    const key = tag ? identity + ":" + tag : identity;
    const read: IResponseRead = { identity, key };
    responseReads.set(context, read);
    const saved = publicResponses.peek<IPublicResponse>(key);
    if (
      !saved ||
      saved.metadata.epoch !== deliveryEpoch ||
      Date.parse(saved.metadata.expiresAt) <= Date.now() + 15_000
    )
      return;
    const entry = await disposable(async () => {
      const raw = await cache.get({
        prefix: CONSISTENCY_CACHE_PREFIX,
        key: saved.immutable,
      });
      return raw ? JSON.parse(raw) : undefined;
    });
    if (
      entry?.epoch === saved.metadata.epoch &&
      typeof entry.body === "string" &&
      typeof entry.contentType === "string" &&
      typeof entry.cacheControl === "string" &&
      !/\b(?:private|no-store)\b/i.test(entry.cacheControl) &&
      entry.dependencies &&
      canReuse() &&
      context.isCurrent?.() &&
      publicResponses.get(key) === saved
    ) {
      read.cached = {
        metadata: saved.metadata,
        body: entry.body,
        contentType: entry.contentType,
        cacheControl: entry.cacheControl,
        dependencies: entry.dependencies,
      };
    }
  }
  const send = (client: IClient, payload: IConsistencyDelivery) => {
    if (payload.type === "invalidate" || payload.type === "resync")
      metrics.deliveredRefs += payload.refs?.length || 0;
    client.socket.send(JSON.stringify(payload));
  };
  async function pumpClient(client: IClient) {
    if (client.busy) return;
    client.busy = true;
    try {
      if (Date.now() - client.heartbeat >= 15000) {
        try {
          await props.verifyAuthorization(client.authorization);
        } catch {
          recipientSockets.disconnect(client.socket);
          clients.delete(client.socket);
          client.socket.close();
          return;
        }
      }
      const status = await store.status();
      if (
        client.epoch !== status.epoch ||
        BigInt(client.cursor) > BigInt(status.cursor) ||
        (BigInt(client.cursor) < BigInt(status.oldest) && client.cursor !== "0")
      ) {
        send(client, {
          protocol: 1,
          type: "resync",
          epoch: status.epoch,
          cursor: status.cursor,
          refs: client.refs,
        });
        client.cursor = status.cursor;
        client.epoch = status.epoch;
        return;
      }
      const queries = await store.queries(client.refs, client.auth);
      const missing = client.refs.filter(
        (ref) => !queries.some((q) => q.ref === ref),
      );
      if (missing.length) {
        send(client, {
          protocol: 1,
          type: "resync",
          epoch: status.epoch,
          cursor: client.cursor,
          refs: missing,
        });
        client.refs = client.refs.filter((ref) => !missing.includes(ref));
      }
      const events = await store.events(client.cursor);
      if (events.length) {
        const changed = queries
          .filter((q) =>
            events.some((event) =>
              event.keys.some(
                (key) =>
                  key in q.dependencies &&
                  BigInt(event.versions[key] || "0") >
                    BigInt(q.dependencies[key] || "0"),
              ),
            ),
          )
          .map((q) => q.ref);
        client.cursor = events.at(-1)!.sequence;
        send(client, {
          protocol: 1,
          type: "invalidate",
          epoch: status.epoch,
          cursor: client.cursor,
          refs: [...new Set(changed)],
        });
      }
      if (Date.now() - client.heartbeat >= 15000) {
        client.heartbeat = Date.now();
        const renewal = await store.renew(client.refs, client.auth);
        send(client, {
          protocol: 1,
          type: "heartbeat",
          epoch: status.epoch,
          cursor: client.cursor,
          degraded: status.degraded,
          ...renewal,
        });
      }
    } finally {
      client.busy = false;
    }
  }
  const recordFailure = (error: unknown) => {
    caughtUpAt = 0;
    metrics.dispatchFailures++;
    retryAt = Date.now() + Math.min(30000, 1000 * 2 ** Math.min(failures++, 5));
    const message =
      error instanceof Error
        ? error.message
        : "Consistency runtime unavailable";
    if (message !== lastError) {
      console.error("Consistency runtime:", message);
      lastError = message;
    }
  };
  const tick = async () => {
    if (busy) {
      pending = true;
      return;
    }
    busy = true;
    try {
      const state = await store.status();
      if (deliveryEpoch !== state.epoch) {
        invalidateConsistencyMemory();
        revision++;
        deliveryEpoch = state.epoch;
        legacyCursor = state.cursor;
      }
      legacyCursor ??= state.cursor;
      if (Date.now() >= retryAt) {
        try {
          const dispatched = await store.dispatch(async (tags, keys) => {
            revision++;
            invalidateConsistencyMemory(keys);
            await props.invalidateTags?.(tags);
          });
          // A single commit may fill several outbox batches. Drain them without
          // waiting for another external notification or the fallback timer.
          if (dispatched) pending = true;
          failures = 0;
          retryAt = 0;
          lastError = "";
        } catch (error) {
          recordFailure(error);
        }
      }
      const delivered = await store.events(legacyCursor);
      if (
        delivered.length &&
        BigInt(delivered.at(-1)!.sequence) < BigInt(state.cursor)
      )
        pending = true;
      if (delivered.length) {
        revision++;
        const keys = [...new Set(delivered.flatMap((event) => event.keys))];
        invalidateConsistencyMemory(keys);
        const resources = await store.resources();
        const topics = [
          ...new Set(
            keys
              .map(
                (key) =>
                  resources.find(
                    (resource) => resource.resource === key.split("|")[0],
                  )?.topic,
              )
              .filter(Boolean),
          ),
        ] as string[];
        await props.publishLegacy?.(topics);
        legacyCursor = delivered.at(-1)!.sequence;
      }
      caughtUpAt =
        !pending &&
        !state.degraded &&
        !state.lagMs &&
        !failures &&
        BigInt(legacyCursor) >= BigInt(state.cursor)
          ? Date.now()
          : 0;
      const pumped = await Promise.allSettled(
        [...clients.values()].map(pumpClient),
      );
      metrics.clientFailures += pumped.filter(
        (result) => result.status === "rejected",
      ).length;
      if (++ticks % 60 === 0) await store.cleanup();
    } catch (error) {
      recordFailure(error);
    } finally {
      busy = false;
      if (pending && timer && !stopped) {
        pending = false;
        void tick();
      }
    }
  };
  return {
    store,
    metrics: () => ({
      ...metrics,
      connections: clients.size,
      subscriptions: [...clients.values()].reduce(
        (sum, client) => sum + client.refs.length,
        0,
      ),
      retryAt,
      lastError,
      memory: process.memoryUsage(),
      queryRequests: Object.fromEntries(queryRequests),
    }),
    start() {
      if (!timer) {
        stopped = false;
        for (const channel of ["sps_consistency", "sps_consistency_delivery"])
          void store.sql
            .listen(channel, () => {
              caughtUpAt = 0;
              void tick();
            })
            .then((listener) => {
              if (stopped) void listener.unlisten();
              else unlisten.push(listener.unlisten);
            })
            .catch(() => undefined);
        timer = setInterval(() => void tick(), 1000);
        timer.unref?.();
        void tick();
      }
      return () => {
        if (timer) clearInterval(timer);
        timer = undefined;
        caughtUpAt = 0;
        deliveryEpoch = undefined;
        revision++;
        stopped = true;
        unlisten.splice(0).forEach((close) => void close());
      };
    },
    tick,
    clearCache() {
      revision++;
      publicResponses.clear();
      return clearHttpResponseCache(cache);
    },
    /** Only an approved public GET can reuse its body and query registration together. */
    cache(options: { observe?: boolean; excludedRoutes?: IRouteRule[] } = {}) {
      const excludedRoutesMatcher = new RouteMatcher(
        options.excludedRoutes || [],
      );
      return createMiddleware(async (c, next) => {
        const context = consistencyContext.getStore();
        if (
          c.req.method !== "GET" ||
          !context ||
          !context.complete ||
          excludedRoutesMatcher.matches(c.req.path, c.req.method) ||
          c.req.header("Cache-Control") === "no-store" ||
          /(?:^|,)\s*no-store\s*(?:,|$)/i.test(
            c.res.headers.get("Cache-Control") ?? "",
          )
        )
          return next();
        const read = responseReads.get(context) ?? {};
        responseReads.set(context, read);
        const key = read.identity ?? responseKey(c);
        const prefix = CONSISTENCY_CACHE_PREFIX;
        if (!options.observe && publicReadAuthorized(c) && read.key) {
          if (
            read.cached &&
            canReuse() &&
            context.isCurrent?.() &&
            [...context.dependencies].every(
              ([key, version]) => read.cached?.dependencies[key] === version,
            )
          ) {
            read.metadata = read.cached.metadata;
            metrics.cacheHits++;
            c.header("X-SPS-Cache", "hit");
            return new Response(read.cached.body, {
              headers: {
                "Content-Type": read.cached.contentType,
                ...(read.cached.cacheControl
                  ? { "Cache-Control": read.cached.cacheControl }
                  : {}),
                "X-SPS-Cache": "hit",
              },
            });
          }
        } else {
          read.key = undefined;
        }
        let status: Awaited<ReturnType<typeof store.status>>;
        try {
          status = await store.status();
          read.status = status;
        } catch {
          c.header("Cache-Control", "no-store");
          return next();
        }
        const pointer = await disposable(() => cache.get({ prefix, key }));
        let candidate:
          { body: string; dependencies: Record<string, string> } | undefined;
        if (pointer) {
          try {
            const raw = await disposable(() =>
              cache.get({ prefix, key: pointer }),
            );
            const entry = raw ? JSON.parse(raw) : undefined;
            if (
              entry?.epoch === status.epoch &&
              (entry.cacheControl === null ||
                typeof entry.cacheControl === "string")
            ) {
              const current = await responseVersions(
                Object.keys(entry.dependencies),
              );
              if (
                Object.entries(entry.dependencies).every(
                  ([k, v]) => current[k] === v,
                )
              ) {
                if (!options.observe)
                  for (const [k, v] of Object.entries(entry.dependencies)) {
                    const previous = context.dependencies.get(k);
                    if (
                      previous === undefined ||
                      BigInt(previous) > BigInt(v as string)
                    )
                      context.dependencies.set(k, v as string);
                    context.resources.add(k.split("|")[0]);
                  }
                context.collections ||= new Map();
                if (!options.observe)
                  for (const [k, v] of Object.entries(
                    entry.collections || {},
                  )) {
                    const previous = context.collections.get(k);
                    if (
                      previous === undefined ||
                      BigInt(previous) > BigInt(v as string)
                    )
                      context.collections.set(k, v as string);
                  }
                if (options.observe) candidate = entry;
                else {
                  read.immutable = pointer;
                  metrics.cacheHits++;
                  c.header("X-SPS-Cache", "hit");
                  return new Response(entry.body, {
                    headers: {
                      "Content-Type": entry.contentType,
                      ...(entry.cacheControl
                        ? { "Cache-Control": entry.cacheControl }
                        : {}),
                      "X-SPS-Cache": "hit",
                    },
                  });
                }
              }
            }
          } catch {
            /* Disposable or unverifiable answers are cache misses. */
          }
        }
        metrics.cacheMisses++;
        await next();
        applyResponseCacheControl(c);
        compactDependencies(context);
        if (
          c.res.status !== 200 ||
          /(?:^|,)\s*no-store\s*(?:,|$)/i.test(
            c.res.headers.get("Cache-Control") || "",
          ) ||
          !context.complete ||
          !context.dependencies.size ||
          c.res.headers.has("Set-Cookie") ||
          !c.res.headers.get("Content-Type")?.includes("application/json")
        )
          return;
        const body = await c.res.clone().text();
        if (candidate) {
          const versions = await store.versions(
            Object.keys(candidate.dependencies),
          );
          if (
            !Object.entries(candidate.dependencies).every(
              ([key, v]) => versions[key] === v,
            )
          )
            metrics.shadowRaces++;
          else if (candidate.body === body) metrics.shadowMatches++;
          else metrics.shadowMismatches++;
        }
        if (Buffer.byteLength(body) > HTTP_CACHE_MAX_ENTRY_BYTES) return;
        const dependencies = Object.fromEntries(context.dependencies);
        const collections = Object.fromEntries(context.collections || []);
        const vector = createHash("sha256")
          .update(JSON.stringify(dependencies))
          .digest("hex");
        const immutable = key + ":" + status.epoch + ":" + vector;
        const value = JSON.stringify({
          body,
          contentType: c.res.headers.get("Content-Type"),
          cacheControl: c.res.headers.get("Cache-Control"),
          epoch: status.epoch,
          dependencies,
          collections,
        });
        await disposable(async () => {
          await cache.set({
            prefix,
            key: immutable,
            value,
            options: { ttl: 300 },
          });
          await cache.set({
            prefix,
            key,
            value: immutable,
            options: { ttl: 300 },
          });
          read.immutable = immutable;
        });
      });
    },
    middleware(
      options: { metadata?: boolean; excludedRoutes?: IRouteRule[] } = {},
    ) {
      const excludedRoutes = new RouteMatcher(options.excludedRoutes ?? []);
      const readRevision = () => (canReuse() ? revision : undefined);
      return createMiddleware(async (c, next) => {
        if (
          c.req.path.startsWith("/public/") &&
          (c.req.method === "GET" || c.req.method === "HEAD") &&
          isGuestRequest(c) &&
          c.req.header("Cache-Control") !== "no-store"
        ) {
          c.set(PUBLIC_ASSET_REVISION_CONTEXT_KEY, readRevision);
          return next();
        }
        if (
          !c.req.path.startsWith("/api/") ||
          c.req.path.startsWith("/api/consistency") ||
          excludedRoutes.matches(c.req.path, c.req.method)
        )
          return next();
        if (
          c.req.method === "GET" &&
          process.env.SPS_CONSISTENCY_DIAGNOSTICS === "true"
        ) {
          const url = new URL(c.req.url);
          url.searchParams.sort();
          const identity = createHash("sha256")
            .update(url.origin + url.pathname + url.search)
            .digest("hex");
          queryRequests.set(identity, (queryRequests.get(identity) || 0) + 1);
          if (queryRequests.size > 1024)
            queryRequests.delete(queryRequests.keys().next().value!);
        }
        const startedAtRevision = revision;
        const context: IConsistencyReadContext = {
          onSnapshotRead(hit) {
            if (hit) {
              metrics.snapshotCacheHits++;
            } else {
              metrics.snapshotCacheMisses++;
            }
          },
          queryTag: c.req
            .header("X-SPS-Query-Tag")
            ?.match(/^sps:q:[a-f0-9]{64}$/)?.[0],
          isCurrent: () => startedAtRevision === revision,
          dependencies: new Map(),
          resources: new Set(),
          complete: true,
          isCovered: (resource) => {
            let entry = coverage.get(resource);
            if (!entry) {
              entry = store.covered(resource).catch(() => false);
              coverage.set(resource, entry);
            }
            return entry;
          },
        };
        return consistencyContext.run(context, async () => {
          const guest = isGuestRequest(c);
          if (
            canReuse() &&
            c.req.method === "GET" &&
            guest &&
            c.req.header("Cache-Control") !== "no-store"
          ) {
            await preparePublicRead(c, context);
          }
          await next();
          compactDependencies(context);
          applyResponseCacheControl(c);
          if (!context.complete) preventReuse(c);
          const tag = context.queryTag;
          const denied = c.res.status === 403;
          if (denied) {
            c.header(CONSISTENCY_HEADER, undefined);
            c.header("Cache-Control", "private, no-store");
          }
          const read = responseReads.get(context);
          if (
            c.req.method !== "GET" ||
            !context.complete ||
            (!context.dependencies.size && !read?.metadata)
          )
            return;
          if (denied) {
            // A cached parent can be missing this child. Track the grant
            // lookup without returning a ref or persisting the error body.
            if (!guest || !tag) return;
          } else if (
            c.res.status < 200 ||
            (c.res.status >= 300 && c.res.status !== 404)
          ) {
            return;
          }
          const token = authorization(c) || "";
          const secret = readRbacSecret(c);
          const operator = rbacSecretMatches(secret);
          try {
            const metadata =
              read?.metadata ??
              (await store.register({
                ...(read?.status ? { status: read.status } : {}),
                auth: consistencyAuth(operator ? `secret:${secret}` : token),
                identity: c.req.url,
                dependencies: Object.fromEntries(context.dependencies),
                collections: Object.fromEntries(context.collections || []),
                tags: tag ? [c.req.path, tag] : [c.req.path],
              }));
            if (denied) return;
            if (
              publicReadAuthorized(c) &&
              tag &&
              !/\bno-store\b/i.test(c.req.header("Cache-Control") ?? "") &&
              HOST_SERVICE_REVALIDATION_SECRET &&
              props.invalidateTags &&
              failures === 0 &&
              options.metadata !== false &&
              c.res.status === 200 &&
              context.isCurrent?.() &&
              !c.res.headers.has("Set-Cookie") &&
              c.res.headers.get("Content-Type")?.includes("application/json") &&
              (context.publicMetadata || !isPrivateResponse(c))
            ) {
              c.header("X-SPS-Public-Cache", "1");
            }
            if (operator) {
              metadata.audience = "service";
            } else {
              metadata.session = consistencyAuth(token);
            }
            if (
              publicReadAuthorized(c) &&
              read?.key &&
              read.immutable &&
              context.isCurrent?.() &&
              !token &&
              !secret &&
              !isPrivateResponse(c) &&
              !c.res.headers.has("Set-Cookie") &&
              canReuse() &&
              metadata.epoch === deliveryEpoch
            ) {
              publicResponses.set(read.key, {
                immutable: read.immutable,
                metadata,
              });
            }
            if (options.metadata !== false || operator) {
              c.header(
                CONSISTENCY_HEADER,
                Buffer.from(JSON.stringify(metadata)).toString("base64url"),
              );
            }
          } catch {
            context.complete = false;
            preventReuse(c);
          }
        });
      });
    },
    receive(socket: IConnection, input: unknown): Promise<void> {
      if (typeof input !== "string" || input.length > 32768) {
        recipientSockets.disconnect(socket);
        return Promise.reject(new Error("Invalid consistency frame"));
      }
      let message;
      try {
        message = JSON.parse(input);
      } catch (error) {
        recipientSockets.disconnect(socket);
        return Promise.reject(error);
      }
      if (message?.type === "heartbeat") {
        recipientSockets.confirm(socket);
        return Promise.resolve();
      }
      const revision = (subscriptionRevisions.get(socket) ?? 0) + 1;
      subscriptionRevisions.set(socket, revision);
      const authorization =
        typeof message?.authorization === "string" ? message.authorization : "";
      if (clients.get(socket)?.authorization !== authorization) {
        recipientSockets.disconnect(socket);
      }
      const previous = subscriptions.get(socket) || Promise.resolve();
      const operation = previous
        .catch(() => undefined)
        .then(() => receive(socket, message, authorization, revision));
      subscriptions.set(socket, operation);
      return operation;
    },
    disconnect(socket: IConnection) {
      subscriptionRevisions.delete(socket);
      recipientSockets.disconnect(socket);
      clients.delete(socket);
    },
    async check(refs: string[], authorization: string) {
      await props.verifyAuthorization(authorization);
      const status = await store.status();
      const renewal = await store.renew(refs, consistencyAuth(authorization));

      return {
        ...status,
        ...renewal,
      };
    },
  };
  async function receive(
    socket: IConnection,
    message: {
      type?: string;
      refs?: unknown;
      cursor?: string;
      epoch?: string;
    } | null,
    authorization: string,
    revision: number,
  ) {
    if (
      message?.type !== "subscribe" ||
      !Array.isArray(message.refs) ||
      message.refs.length > 100 ||
      !message.refs.every(
        (ref: unknown) => typeof ref === "string" && ref.length < 128,
      )
    )
      throw new Error("Invalid consistency subscriptions");
    const principal = await props.verifyAuthorization(authorization);
    const auth = consistencyAuth(authorization);
    const status = await store.status();
    const refs = [...new Set(message.refs)] as string[];
    const valid = await store.queries(refs, auth);
    const cursor =
      message.cursor &&
      /^\d{1,19}$/.test(message.cursor) &&
      message.cursor !== "0"
        ? String(message.cursor)
        : status.cursor;
    const client: IClient = {
      socket,
      auth,
      authorization,
      refs: valid.map((q) => q.ref),
      cursor,
      epoch: message.epoch || status.epoch,
      heartbeat: Date.now(),
      busy: false,
    };
    // Always check each ref's baseline: the connection cursor can be newer
    // than a GET that finished after another query advanced that cursor.
    const changed = await store.changed(refs, auth);
    if (subscriptionRevisions.get(socket) !== revision) return;
    clients.set(socket, client);
    if (principal) await recipientSockets.connect(socket, principal);
    if (changed.length)
      send(client, {
        protocol: 1,
        type: "resync",
        epoch: status.epoch,
        cursor,
        refs: changed,
      });
    await pumpClient(client);
    send(client, {
      protocol: 1,
      type: "ready",
      refs: client.refs,
      epoch: status.epoch,
      cursor: client.cursor,
      degraded: status.degraded,
    });
    if (subscriptionRevisions.get(socket) === revision)
      recipientSockets.ready(socket);
  }
}
