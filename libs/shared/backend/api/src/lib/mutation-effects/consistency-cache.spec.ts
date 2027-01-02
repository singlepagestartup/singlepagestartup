/**
 * BDD Suite: Consistency cache and WebSocket delivery.
 *
 * Given authorized reads and a client subscribed to query refs
 * When data changes or a heartbeat is due
 * Then the API keeps cached reads scoped and reports the confirmed leases.
 */
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { cors } from "hono/cors";
import { logger, resolveCorsOrigin } from "@sps/backend-utils";
import { ConsistencyStore } from "@sps/providers-db/consistency";
import { getPostgresClient } from "@sps/shared-backend-database-config";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PostgresError } from "postgres";
import {
  CONSISTENCY_CACHE_PREFIX,
  CONSISTENCY_LEASE_MS,
  RBAC_PUBLIC_CONTEXT_KEY,
} from "@sps/shared-utils";
const values = new Map<string, string>();
let mockRevalidationConfigured = true;
jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  get HOST_SERVICE_REVALIDATION_SECRET() {
    return mockRevalidationConfigured ? "enabled-in-test" : undefined;
  },
  RBAC_SECRET_KEY: "operator-test-key",
  API_CORS_ALLOWED_ORIGINS: "https://app.example.com,https://admin.example.com",
}));
jest.mock("@sps/providers-kv", () => ({
  Provider: class {
    async get({ prefix, key }: any) {
      return values.get(prefix + key);
    }
    async set({ prefix, key, value }: any) {
      values.set(prefix + key, value);
    }
    async delByPrefix({ prefix }: { prefix: string }) {
      for (const key of values.keys())
        if (key.startsWith(prefix)) values.delete(key);
    }
  },
}));
jest.mock("@sps/shared-backend-database-config", () => ({
  ...jest.requireActual("@sps/shared-backend-database-config"),
  getPostgresClient: jest.fn(),
}));
import { createConsistencyRuntime, consistencyAuth } from "./consistency";
import { consistencyContext } from "../repository/database/context";
import {
  approveGuestMetadata,
  registerRecordRoute,
} from "../repository/database/record-access";

const queryTag = "sps:q:" + "a".repeat(64);
interface IAuthorizationEnv {
  Variables: Record<typeof RBAC_PUBLIC_CONTEXT_KEY, boolean>;
}

it("tracks a tagged record denial for Next without disclosing a ref or caching its response", async () => {
  values.clear();
  const route = "/api/test/grants";
  registerRecordRoute(route);
  const path = route + "/00000000-0000-4000-8000-000000000001";
  const dependencies = {
    "permissions|=|path": "1",
    "bindings|permission|id": "2",
  };
  const register = jest.fn(async () => ({ ref: "internal" }));
  const runtime = createConsistencyRuntime({
    store: { register } as any,
    verifyAuthorization: async () => {},
  });
  const app = new Hono();
  app.use(runtime.middleware());
  let status: 401 | 403 | 404 | 500 = 403;
  app.use(async (c) => {
    const read = consistencyContext.getStore()!;
    read.dependencies = new Map(Object.entries(dependencies));
    if (c.req.query("partial")) read.complete = false;
    throw new HTTPException(status);
  });
  const get = (url = path, tag = queryTag) =>
    app.request(url, { headers: { "X-SPS-Query-Tag": tag } });
  const denied = await get();
  expect(denied.status).toBe(403);
  expect(denied.headers.get("Cache-Control")).toBe("private, no-store");
  expect(denied.headers.has("X-SPS-Consistency")).toBe(false);
  expect(denied.headers.has("X-SPS-Public-Cache")).toBe(false);
  expect(denied.headers.has("X-SPS-Cache")).toBe(false);
  expect(await denied.text()).not.toContain("internal");
  expect(values.size).toBe(0);
  expect(register).toHaveBeenCalledWith(
    expect.objectContaining({ dependencies, tags: [path, queryTag] }),
  );
  await get(path, "");
  await get(path, "sps:q:invalid");
  await get(path + "?partial=1");
  await get("/api/test/unregistered");
  status = 401;
  await get();
  status = 500;
  await get();
  expect(register).toHaveBeenCalledTimes(2);
  status = 404;
  const absent = await get();
  expect(absent.headers.has("X-SPS-Consistency")).toBe(true);
  expect(absent.headers.has("X-SPS-Public-Cache")).toBe(false);
  expect(register).toHaveBeenCalledTimes(3);
});

it("omits a private diagnostic read from consistency registration even when the caller supplies a query tag", async () => {
  const register = jest.fn();
  const runtime = createConsistencyRuntime({
    store: { register } as any,
    verifyAuthorization: async () => {},
  });
  const app = new Hono();
  const path = "/api/rbac/subjects/diagnostics/events";
  app.use(
    runtime.middleware({
      excludedRoutes: [
        {
          regexPath: /^\/api\/rbac\/subjects\/diagnostics\/events$/,
          methods: ["GET"],
        },
      ],
    }),
  );
  app.get(path, (c) => {
    expect(consistencyContext.getStore()).toBeUndefined();
    c.header("Cache-Control", "private, no-store");
    return c.json({ data: [] });
  });
  const result = await app.request(path, {
    headers: { Authorization: "Bearer synthetic", "X-SPS-Query-Tag": queryTag },
  });
  expect(result.status).toBe(200);
  expect(result.headers.get("Cache-Control")).toBe("private, no-store");
  expect(result.headers.has("X-SPS-Consistency")).toBe(false);
  expect(register).not.toHaveBeenCalled();
});

it("keeps authenticated reads private when dependency tracking is incomplete", async () => {
  const register = jest.fn();
  const runtime = createConsistencyRuntime({
    store: { register } as any,
    verifyAuthorization: async () => {},
  });
  const app = new Hono<IAuthorizationEnv>();
  app.use(runtime.middleware());
  app.get("/api/test/private", (c) => {
    c.set(RBAC_PUBLIC_CONTEXT_KEY, false);
    consistencyContext.getStore()!.complete = false;
    return c.json({ data: [] });
  });
  const response = await app.request("/api/test/private", {
    headers: { Authorization: "Bearer synthetic" },
  });
  expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  expect(response.headers.has("X-SPS-Consistency")).toBe(false);
  expect(register).not.toHaveBeenCalled();
});

it("allows only registered anonymous metadata to be reused by Next", async () => {
  const register = jest.fn(async () => ({ ref: "list" }));
  const runtime = createConsistencyRuntime({
    store: { register } as any,
    invalidateTags: async () => {},
    verifyAuthorization: async () => {},
  });
  const app = new Hono<IAuthorizationEnv>();
  app.use(runtime.middleware());
  app.get("/api/test/metadata", (c) => {
    const read = consistencyContext.getStore()!;
    read.dependencies.set("list|fk|lookup", "0");
    c.set(RBAC_PUBLIC_CONTEXT_KEY, !c.req.query("not-authorized"));
    if (!c.req.query("hidden")) approveGuestMetadata(c);
    if (c.req.query("session")) c.header("Set-Cookie", "locale=en");
    c.header("Cache-Control", "private, no-store");
    return c.json({ metadataOnly: true, data: [] });
  });
  const get = (search = "", headers = {}) =>
    app.request("/api/test/metadata" + search, {
      headers: { "X-SPS-Query-Tag": queryTag, ...headers },
    });
  const guest = await get();
  expect(guest.headers.get("X-SPS-Public-Cache")).toBe("1");
  expect(guest.headers.get("Cache-Control")).toBe("private, no-store");
  expect(
    (await get("", { "Cache-Control": "no-store" })).headers.has(
      "X-SPS-Public-Cache",
    ),
  ).toBe(false);
  for (const header of ["Authorization", "Cookie", "X-RBAC-SECRET-KEY"]) {
    const response = await get("", { [header]: "test" });
    expect(response.headers.has("X-SPS-Public-Cache")).toBe(false);
  }
  for (const url of ["?hidden=1", "?session=1", "?not-authorized=1"]) {
    expect((await get(url)).headers.has("X-SPS-Public-Cache")).toBe(false);
  }
  try {
    mockRevalidationConfigured = false;
    expect((await get()).headers.has("X-SPS-Public-Cache")).toBe(false);
  } finally {
    mockRevalidationConfigured = true;
  }
  register.mockRejectedValueOnce(new Error("offline"));
  const failure = await get();
  expect(failure.headers.has("X-SPS-Public-Cache")).toBe(false);
  expect(failure.headers.get("Cache-Control")).toBe("private, no-store");
});

it("keeps personalized responses and session creation out of public caches after public authorization", async () => {
  values.clear();
  const key = "public.fixture|id|one";
  const runtime = createConsistencyRuntime({
    store: {
      status: async () => ({ epoch: "test" }),
      versions: async () => ({ [key]: "1" }),
      register: async () => ({ ref: "fixture" }),
    } as any,
    invalidateTags: async () => {},
    verifyAuthorization: async () => {},
  });
  const app = new Hono<IAuthorizationEnv>();
  app.use(runtime.middleware());
  app.use(async (c, next) => {
    c.set(RBAC_PUBLIC_CONTEXT_KEY, true);
    return next();
  });
  app.use(runtime.cache());
  const render = jest.fn();
  app.get("/api/public-profile", (c) => {
    consistencyContext.getStore()!.dependencies.set(key, "1");
    render();
    c.header("Cache-Control", "public, max-age=60");
    if (c.req.query("session")) {
      c.header("Set-Cookie", "session=personal");
    }
    if (c.req.query("private")) {
      c.header("Cache-Control", "private");
    }
    return c.json({ owner: c.req.header("Authorization") ?? "guest" });
  });
  const read = (suffix = "", headers = {}) =>
    app.request("/api/public-profile" + suffix, {
      headers: { "X-SPS-Query-Tag": queryTag, ...headers },
    });

  const visitor = await read();
  expect(visitor.headers.get("X-SPS-Public-Cache")).toBe("1");
  expect(visitor.headers.get("Cache-Control")).toBe("no-cache");
  expect(await visitor.json()).toEqual({ owner: "guest" });
  const cachedVisitor = await read();
  expect(cachedVisitor.headers.get("X-SPS-Cache")).toBe("hit");
  expect(cachedVisitor.headers.get("Cache-Control")).toBe("no-cache");
  expect(render).toHaveBeenCalledTimes(1);

  const personal = { Authorization: "Bearer personal" };
  for (let i = 0; i < 2; i++) {
    const response = await read("", personal);
    expect(await response.json()).toEqual({ owner: "Bearer personal" });
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(response.headers.has("X-SPS-Public-Cache")).toBe(false);
    expect(response.headers.has("X-SPS-Cache")).toBe(false);
  }
  for (let i = 0; i < 2; i++) {
    const response = await read("?session=1");
    expect(response.headers.get("Set-Cookie")).toBe("session=personal");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(response.headers.has("X-SPS-Public-Cache")).toBe(false);
    expect(response.headers.has("X-SPS-Cache")).toBe(false);
  }
  expect(render).toHaveBeenCalledTimes(5);

  // A private response must reach the controller again, even without no-store.
  for (let i = 0; i < 2; i++) {
    const response = await read("?private=1");
    expect(response.headers.get("Cache-Control")).toBe("private");
    expect(response.headers.has("X-SPS-Public-Cache")).toBe(false);
  }
  expect(render).toHaveBeenCalledTimes(7);
  expect(await (await read()).json()).toEqual({ owner: "guest" });
});

it("reuses the registered public response until a dependency changes or delivery stops", async () => {
  values.clear();
  const key = "public.fixture|id|one";
  const authKey = "permission.fixture|id|one";
  let authVersion = "1";
  const status = { epoch: "test", cursor: "0", degraded: false };
  let version = "1";
  let delivered: string[] = [];
  const store = {
    sql: { listen: async () => ({ unlisten: jest.fn() }) },
    status: jest.fn(async () => status),
    events: async () =>
      delivered.length ? [{ keys: delivered, sequence: "1" }] : [],
    dispatch: async () => 0,
    resources: async () => [],
    versions: jest.fn(async () => ({ [key]: version, [authKey]: authVersion })),
    register: jest.fn(async () => ({
      ...status,
      ref: "ref-" + version,
      expiresAt: new Date(Date.now() + 60000).toISOString(),
    })),
  };
  const runtime = createConsistencyRuntime({
    store: store as any,
    publicReads: true,
    invalidateTags: async () => {},
    verifyAuthorization: async () => {},
  });
  const app = new Hono<IAuthorizationEnv>();
  let allowed = true;
  app.use(runtime.middleware());
  const authorize = jest.fn();
  app.use(async (c, next) => {
    authorize();
    if (!allowed) return c.json({ error: "Forbidden" }, 403);
    consistencyContext.getStore()!.dependencies.set(authKey, authVersion);
    c.set(RBAC_PUBLIC_CONTEXT_KEY, true);
    return next();
  });
  app.use(runtime.cache());
  app.get("/api/public", (c) => {
    consistencyContext.getStore()!.dependencies.set(key, version);
    return c.json({ data: version });
  });
  const get = (headers?: Record<string, string>) =>
    app.request("/api/public", {
      headers: { "X-SPS-Query-Tag": queryTag, ...headers },
    });
  const stop = runtime.start();
  try {
    await new Promise((resolve) => setTimeout(resolve, 0));
    const first = await get();
    expect(first.headers.get("X-SPS-Public-Cache")).toBe("1");
    expect(store.register).toHaveBeenCalledTimes(1);
    store.status.mockClear();
    store.versions.mockClear();
    const hit = await get();
    expect(hit.headers.get("X-SPS-Cache")).toBe("hit");
    expect(hit.headers.get("X-SPS-Public-Cache")).toBe("1");
    expect(hit.headers.get("X-SPS-Consistency")).toBe(
      first.headers.get("X-SPS-Consistency"),
    );
    expect(authorize).toHaveBeenCalledTimes(2);
    expect(store.status).not.toHaveBeenCalled();
    expect(store.versions).not.toHaveBeenCalled();
    expect(store.register).toHaveBeenCalledTimes(1);
    // A changed authorization dependency cannot reuse the former registration,
    // even while delivery has not published the change.
    authVersion = "2";
    const changedPermission = await get();
    expect(changedPermission.headers.has("X-SPS-Cache")).toBe(false);
    expect(store.versions).toHaveBeenCalled();
    expect(store.register).toHaveBeenCalledTimes(2);
    allowed = false;
    expect((await get()).status).toBe(403);
    await app.request("/api/public?lang=fr");
    values.clear();
    expect((await get()).status).toBe(403);
    expect(authorize).toHaveBeenCalledTimes(6);
    allowed = true;
    await get();
    for (const header of ["Authorization", "Cookie", "X-RBAC-SECRET-KEY"]) {
      const request = () => get({ [header]: "test" });
      await request();
      store.versions.mockClear();
      const privateResponse = await request();
      expect(privateResponse.headers.has("X-SPS-Cache")).toBe(false);
      expect(privateResponse.headers.has("X-SPS-Public-Cache")).toBe(false);
      expect(privateResponse.headers.get("Cache-Control")).toBe(
        "private, no-store",
      );
    }
    delivered = ["public.fixture|id|different"];
    await runtime.tick();
    store.versions.mockClear();
    await get();
    expect(store.versions).not.toHaveBeenCalled();
    delivered = [key];
    version = "2";
    await runtime.tick();
    expect(await (await get()).json()).toEqual({ data: "2" });
    expect(store.versions).toHaveBeenCalled();
    delivered = [];
    status.degraded = true;
    await runtime.tick();
    version = "3";
    expect(await (await get()).json()).toEqual({ data: "3" });
  } finally {
    stop();
  }
  version = "4";
  expect(await (await get()).json()).toEqual({ data: "4" });
});

it("batches simultaneous response validations and tests each version independently", async () => {
  values.clear();
  const versions: Record<string, string> = { first: "1", second: "1" };
  const store = {
    status: async () => ({ epoch: "test", cursor: "0" }),
    register: async () => ({ ref: "ref" }),
    versions: jest.fn(async (_keys: string[]) => versions),
  };
  const runtime = createConsistencyRuntime({
    store: store as any,
    verifyAuthorization: async () => {},
  });
  const app = new Hono<IAuthorizationEnv>();
  app.use(runtime.middleware());
  app.use(async (c, next) => {
    c.set(RBAC_PUBLIC_CONTEXT_KEY, true);
    await next();
  });
  app.use(runtime.cache());
  app.get("/api/:field", (c) => {
    const field = c.req.param("field");
    consistencyContext.getStore()!.dependencies.set(field, versions[field]);
    return c.json({ data: versions[field] });
  });
  const pair = () =>
    Promise.all([app.request("/api/first"), app.request("/api/second")]);
  await pair();
  versions.second = "2";
  const [unchanged, changed] = await pair();
  expect(store.versions).toHaveBeenCalledTimes(1);
  expect(new Set(store.versions.mock.calls[0][0])).toEqual(
    new Set(["first", "second"]),
  );
  expect(unchanged.headers.get("X-SPS-Cache")).toBe("hit");
  expect(changed.headers.has("X-SPS-Cache")).toBe(false);
  expect(await changed.json()).toEqual({ data: "2" });
});

it("binds a consistency reference to the API credential that authorized the read", async () => {
  const register = jest.fn(async () => ({ ref: "fixture" }));
  const runtime = createConsistencyRuntime({
    store: { register } as any,
    verifyAuthorization: async () => {},
  });
  const app = new Hono();
  app.use(runtime.middleware());
  app.get("/api/fixture", (c) => {
    consistencyContext
      .getStore()!
      .dependencies.set("public.fixture|reset", "0");
    return c.json({ data: "fixture" });
  });
  const cookie =
    "rbac.subject.jwt=old-session; rbac.secret-key=operator-test-key";
  const read = async (headers: Record<string, string>) => {
    const response = await app.request("/api/fixture", { headers });
    const metadata = response.headers.get("X-SPS-Consistency");
    return JSON.parse(Buffer.from(metadata!, "base64url").toString());
  };
  expect(await read({ Cookie: cookie })).toEqual({
    ref: "fixture",
    session: consistencyAuth(""),
  });
  expect(
    await read({ Authorization: "Bearer visitor", Cookie: cookie }),
  ).toEqual({
    ref: "fixture",
    session: consistencyAuth("visitor"),
  });
  expect(await read({ "X-RBAC-SECRET-KEY": "wrong" })).toEqual({
    ref: "fixture",
    session: consistencyAuth(""),
  });
  expect(await read({ "X-RBAC-SECRET-KEY": "operator-test-key" })).toEqual({
    ref: "fixture",
    audience: "service",
  });
});

/** Warmed response bodies must neither reuse another origin's CORS grant nor bypass authorization. */
it("checks authorization and recomputes CORS for every cached response", async () => {
  values.clear();
  const key = "public.fixture|id|record";
  const store: any = {
    status: async () => ({ epoch: "test" }),
    versions: async () => ({ [key]: "0" }),
    register: async () => ({
      protocol: 1,
      ref: "ref",
      epoch: "test",
      cursor: "0",
      expiresAt: new Date(Date.now() + 60000).toISOString(),
    }),
    covered: async () => true,
  };
  const runtime = createConsistencyRuntime({
    store,
    verifyAuthorization: async () => {},
  });
  const app = new Hono<IAuthorizationEnv>();
  let permitted = true;
  app.use(cors({ origin: resolveCorsOrigin, credentials: true }));
  app.use(runtime.middleware());
  app.use(async (c, next) => {
    c.set(RBAC_PUBLIC_CONTEXT_KEY, permitted);
    if (!permitted) {
      return c.json({ error: "Permission error. Forbidden" }, 403);
    }
    return next();
  });
  app.use(runtime.cache());
  const read = jest.fn((c) => {
    consistencyContext.getStore()!.dependencies.set(key, "0");
    return c.json({ data: "fixture" });
  });
  app.get("/api/fixture", read);
  const request = (origin: string) =>
    app.request("/api/fixture", { headers: { Origin: origin } });

  await request("https://app.example.com");
  for (const origin of [
    "https://admin.example.com",
    "https://unlisted.example.net",
    "null",
  ]) {
    const response = await request(origin);
    const allowedOrigin =
      origin === "https://admin.example.com" ? origin : null;

    expect(response.headers.get("X-SPS-Cache")).toBe("hit");
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe(
      allowedOrigin,
    );
    expect(response.headers.get("Vary")).toContain("Origin");
  }
  expect(read).toHaveBeenCalledTimes(1);

  permitted = false;
  const denied = await request("https://app.example.com");
  expect(denied.status).toBe(403);
  expect(denied.headers.get("X-SPS-Cache")).not.toBe("hit");
  expect(read).toHaveBeenCalledTimes(1);
});

it("clears only API response envelopes and pointers, preserving unrelated KV state", async () => {
  values.clear();
  values.set(CONSISTENCY_CACHE_PREFIX + ":pointer", "envelope");
  values.set(CONSISTENCY_CACHE_PREFIX + ":envelope", "response");
  values.set("sps-consistency:v1:old-pointer", "old");
  values.set("sps-consistency:v2:old-envelope", "old");
  values.set("sps-consistency-other:state", "keep");
  values.set("mcp:oauth:client", "oauth");
  values.set("rbac:subject:preferences", "preferences");
  const runtime = createConsistencyRuntime({
    store: {} as any,
    verifyAuthorization: async () => {},
  });
  await runtime.clearCache();
  expect([...values.entries()]).toEqual([
    ["sps-consistency-other:state", "keep"],
    ["mcp:oauth:client", "oauth"],
    ["rbac:subject:preferences", "preferences"],
  ]);
});

it.each(["Authorization", "Cookie", "X-RBAC-SECRET-KEY"])(
  "never reuses responses with %s and checks each anonymous request",
  async (header) => {
    values.clear();
    const key = "public.fixture|id|record";
    const store: any = {
      status: async () => ({ epoch: "test" }),
      versions: async () => ({ [key]: "0" }),
      register: async () => ({
        protocol: 1,
        ref: "ref",
        epoch: "test",
        cursor: "0",
        expiresAt: new Date(Date.now() + 60000).toISOString(),
      }),
      covered: async () => true,
    };
    const runtime = createConsistencyRuntime({
      store,
      verifyAuthorization: async () => {},
    });
    const app = new Hono<IAuthorizationEnv>();
    app.use(runtime.middleware());
    app.use(async (c, next) => {
      c.set(RBAC_PUBLIC_CONTEXT_KEY, true);
      if (!c.req.header(header)) {
        return c.json({ error: "Forbidden" }, 403);
      }
      return next();
    });
    app.use(runtime.cache());
    const read = jest.fn((c) => {
      consistencyContext.getStore()!.dependencies.set(key, "0");
      return c.json({ data: { owner: c.req.header(header) } });
    });
    app.get("/api/fixture", read);
    const credential = (actor: string) =>
      header === "Cookie" ? "rbac.subject.jwt=" + actor : actor;
    const request = (actor: string) =>
      app.request("/api/fixture", { headers: { [header]: credential(actor) } });
    await request("actor-a");
    expect((await request("actor-a")).headers.has("X-SPS-Cache")).toBe(false);
    const other = await request("actor-b");
    expect(await other.json()).toHaveProperty(
      "data.owner",
      credential("actor-b"),
    );
    const anonymous = await app.request("/api/fixture");
    expect(anonymous.status).toBe(403);
    expect(await anonymous.json()).toEqual({ error: "Forbidden" });
    expect(read).toHaveBeenCalledTimes(3);
    expect(values.size).toBe(0);
  },
);

it("rechecks the Permission before a warm hit and bypasses the cache without a public decision", async () => {
  values.clear();
  const key = "public.fixture|id|record";
  const store: any = {
    status: jest.fn(async () => ({
      epoch: "test",
      cursor: "0",
      oldest: "0",
      degraded: false,
    })),
    versions: async () => ({ [key]: "0" }),
    register: async () => ({
      protocol: 1,
      ref: "ref",
      epoch: "test",
      cursor: "0",
      expiresAt: new Date(Date.now() + 60000).toISOString(),
    }),
    covered: async () => true,
  };
  const runtime = createConsistencyRuntime({
    store,
    verifyAuthorization: async () => {},
  });
  let granted: boolean | undefined = true;
  let privateHeader = false;
  const app = new Hono<IAuthorizationEnv>();
  app.use(runtime.middleware());
  app.use(async (c, next) => {
    if (granted !== undefined) c.set(RBAC_PUBLIC_CONTEXT_KEY, granted);
    if (privateHeader) c.header("Cache-Control", "private");
    await next();
  });
  app.use(runtime.cache());
  const read = jest.fn((c) => {
    consistencyContext.getStore()!.dependencies.set(key, "0");
    return c.json({ data: granted ? "published" : "restricted" });
  });
  app.get("/api/fixture", read);
  const request = () => app.request("/api/fixture");
  await request();
  expect((await request()).headers.get("X-SPS-Cache")).toBe("hit");
  store.status.mockClear();
  for (granted of [false, undefined]) {
    const response = await request();
    expect(response.headers.has("X-SPS-Cache")).toBe(false);
    expect(await response.json()).toEqual({ data: "restricted" });
    if (granted === false)
      expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  }
  granted = true;
  privateHeader = true;
  expect((await request()).headers.has("X-SPS-Cache")).toBe(false);
  expect(read).toHaveBeenCalledTimes(4);
  expect(store.status).not.toHaveBeenCalled();
});

it("keeps the deployed health probe independent of a stalled cache-version lookup", async () => {
  const template = readFileSync(
    resolve(
      __dirname,
      "../../../../../../../tools/deployer/api/docker-compose.api.yaml.j2",
    ),
    "utf8",
  );
  const command: string[] = JSON.parse(template.match(/test: (\[.*\])/)![1]);
  const headers = new Headers();
  command.forEach((argument, index) => {
    if (argument === "--header") {
      const [name, ...value] = command[index + 1].split(":");
      headers.set(name, value.join(":").trim());
    }
  });
  expect(headers.get("Cache-Control")).toBe("no-store");
  const path = new URL(command.at(-1)!).pathname;
  const store: any = {
    status: jest.fn(() => new Promise(() => {})),
    register: jest.fn(),
  };
  const runtime = createConsistencyRuntime({
    store,
    verifyAuthorization: async () => {},
  });
  const app = new Hono<IAuthorizationEnv>();
  app.use(runtime.middleware());
  app.use(async (c, next) => {
    c.set(RBAC_PUBLIC_CONTEXT_KEY, true);
    await next();
  });
  app.use(runtime.cache());
  app.get(path, (c) => c.json({ data: null }));

  const response = await app.request(path, { headers });

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ data: null });
  expect(store.status).not.toHaveBeenCalled();
  expect(store.register).not.toHaveBeenCalled();
});

it("keeps sending heartbeats while Next invalidation is failing", async () => {
  const status = { epoch: "test", cursor: "0", oldest: "0", degraded: true };
  const store: any = {
    status: async () => status,
    queries: async () => [],
    changed: async () => [],
    events: async () => [],
    renew: async () => ({
      refs: [],
      renewedRefs: [],
      expiresAt: new Date(Date.now() + 60000).toISOString(),
    }),
    dispatch: async () => {
      throw new Error("Next unavailable");
    },
  };
  const runtime = createConsistencyRuntime({
    store,
    verifyAuthorization: async () => {},
  });
  const send = jest.fn();
  const log = jest.spyOn(console, "error").mockImplementation(() => {});
  try {
    await runtime.receive(
      { send, close: jest.fn() },
      JSON.stringify({
        type: "subscribe",
        refs: [],
        cursor: "0",
        epoch: "test",
      }),
    );
    send.mockClear();
    jest.useFakeTimers({ now: Date.now() + 16000 });
    await runtime.tick();
    expect(runtime.metrics().dispatchFailures).toBe(1);
    expect(
      send.mock.calls.some(([body]) => JSON.parse(body).type === "heartbeat"),
    ).toBe(true);
  } finally {
    jest.useRealTimers();
    log.mockRestore();
  }
});

describe("WebSocket lease renewal", () => {
  const subscribedAt = Date.parse("2026-12-16T12:00:00.000Z");
  const heartbeatAt = subscribedAt + 15_000;
  const authorization = "Bearer session";
  const refs = ["short-lease", "live-lease"];
  const status = {
    epoch: "lease-epoch",
    cursor: "17",
    oldest: "15",
    degraded: true,
    lagMs: 2501,
  };
  const deadlock = new PostgresError({
    code: "40P01",
    message: "deadlock detected",
  });

  beforeEach(() => {
    jest.useFakeTimers({ now: subscribedAt });
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  async function subscribe() {
    const registrations = refs.map((ref) => ({
      ref,
      auth: consistencyAuth(authorization),
      dependencies: {},
      expires_at: new Date(heartbeatAt + (ref === "short-lease" ? 1 : 60_000)),
    }));
    const transaction = jest
      .fn<Promise<{ ref: string }[]>, []>()
      .mockResolvedValueOnce(refs.map((ref) => ({ ref })))
      .mockImplementationOnce(async () => {
        // The short lease expires between the lock read and the update.
        jest.setSystemTime(heartbeatAt + 1);
        return [{ ref: "live-lease" }];
      });
    const begin = jest.fn(
      async (
        _mode: string,
        run: (sql: typeof transaction) => Promise<unknown>,
      ) => run(transaction),
    );
    jest.mocked(getPostgresClient).mockReturnValueOnce({
      begin,
    } as unknown as ReturnType<typeof getPostgresClient>);
    const store = new ConsistencyStore();
    jest.spyOn(store, "status").mockResolvedValue(status);
    jest.spyOn(store, "queries").mockResolvedValue(registrations);
    jest.spyOn(store, "changed").mockResolvedValue([]);
    jest.spyOn(store, "events").mockResolvedValue([]);
    const dispatch = jest.spyOn(store, "dispatch").mockResolvedValue(0);
    const verifyAuthorization = jest.fn<Promise<void>, [string]>();
    verifyAuthorization.mockResolvedValue(undefined);
    const runtime = createConsistencyRuntime({ store, verifyAuthorization });
    const send = jest.fn<void, [string]>();
    await runtime.receive(
      { send, close: jest.fn() },
      JSON.stringify({
        type: "subscribe",
        authorization,
        refs,
        epoch: status.epoch,
        cursor: "16",
      }),
    );
    send.mockClear();
    verifyAuthorization.mockClear();
    jest.setSystemTime(heartbeatAt);
    return { runtime, send, begin, dispatch, verifyAuthorization };
  }

  it("renews only the live lease after a deadlock", async () => {
    const { runtime, send, begin, dispatch, verifyAuthorization } =
      await subscribe();
    begin.mockRejectedValueOnce(deadlock);

    await runtime.tick();

    expect(verifyAuthorization.mock.calls).toEqual([[authorization]]);
    expect(begin).toHaveBeenCalledTimes(2);
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(send.mock.calls.map(([body]) => JSON.parse(body))).toEqual([
      {
        protocol: 1,
        type: "heartbeat",
        epoch: status.epoch,
        cursor: "16",
        degraded: true,
        refs: ["short-lease"],
        renewedRefs: ["live-lease"],
        expiresAt: new Date(heartbeatAt + CONSISTENCY_LEASE_MS).toISOString(),
      },
    ]);
    expect(runtime.metrics()).toMatchObject({
      clientFailures: 0,
      dispatchFailures: 0,
    });
  });

  it("counts one client failure when renewal attempts run out", async () => {
    const { runtime, send, begin, dispatch, verifyAuthorization } =
      await subscribe();
    begin.mockRejectedValue(deadlock);
    jest.spyOn(logger, "errorEvent").mockImplementation(() => undefined);

    await runtime.tick();

    expect(verifyAuthorization.mock.calls).toEqual([[authorization]]);
    expect(begin).toHaveBeenCalledTimes(3);
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(send).not.toHaveBeenCalled();
    expect(runtime.metrics()).toMatchObject({
      clientFailures: 1,
      dispatchFailures: 0,
      retryAt: 0,
    });
  });
});

it("checks authorization and PostgreSQL versions before a public cache hit, including a late stale SET", async () => {
  values.clear();
  let generation = "0",
    reads = 0,
    denied = false;
  const key = "public.fixture|id|record";
  const store: any = {
    status: async () => ({
      epoch: "test",
      cursor: "0",
      oldest: "0",
      degraded: false,
    }),
    versions: async () => ({ [key]: generation }),
    register: async () => ({
      protocol: 1,
      ref: "ref",
      epoch: "test",
      cursor: "0",
      expiresAt: new Date(Date.now() + 60000).toISOString(),
    }),
    covered: async () => true,
  };
  const runtime = createConsistencyRuntime({
    store,
    verifyAuthorization: async () => {},
  });
  const app = new Hono<IAuthorizationEnv>();
  app.use(runtime.middleware());
  app.use(async (c, next) => {
    if (denied) return c.json({ error: "Forbidden" }, 403);
    c.set(RBAC_PUBLIC_CONTEXT_KEY, true);
    return next();
  });
  app.use(runtime.cache());
  let release!: () => void, started!: () => void;
  let wait = false;
  const gate = new Promise<void>((resolve) => (release = resolve)),
    ready = new Promise<void>((resolve) => (started = resolve));
  app.get("/api/fixture", async (c) => {
    reads++;
    const observed = generation;
    consistencyContext.getStore()!.dependencies.set(key, observed);
    if (wait) {
      wait = false;
      started();
      await gate;
    }
    return c.json({ data: { version: observed } });
  });
  const request = () => app.request("/api/fixture");
  expect((await request()).status).toBe(200);
  expect((await request()).headers.get("X-SPS-Cache")).toBe("hit");
  expect(reads).toBe(1);
  denied = true;
  expect((await request()).status).toBe(403);
  expect(reads).toBe(1);
  denied = false;
  values.clear();
  wait = true;
  const stale = request();
  await ready;
  generation = "1";
  await request();
  release();
  await stale;
  const reconciled = await request();
  expect(await reconciled.json()).toHaveProperty("data.version", "1");
  expect(reconciled.headers.get("X-SPS-Cache")).not.toBe("hit");
});

it("observe mode always reads fresh data and reports an untracked cached-body difference", async () => {
  values.clear();
  const key = "public.fixture|reset";
  const store: any = {
    status: async () => ({
      epoch: "observe",
      cursor: "0",
      oldest: "0",
      degraded: false,
    }),
    versions: async () => ({ [key]: "0" }),
    register: async () => ({
      protocol: 1,
      ref: "shadow",
      epoch: "observe",
      cursor: "0",
      expiresAt: new Date(Date.now() + 60000).toISOString(),
    }),
    covered: async () => true,
  };
  const runtime = createConsistencyRuntime({
    store,
    verifyAuthorization: async () => {},
  });
  const app = new Hono<IAuthorizationEnv>();
  app.use(runtime.middleware({ metadata: false }));
  app.use(async (c, next) => {
    c.set(RBAC_PUBLIC_CONTEXT_KEY, true);
    await next();
  });
  app.use(runtime.cache({ observe: true }));
  let reads = 0,
    value = "before";
  app.get("/api/fixture", (c) => {
    reads++;
    consistencyContext.getStore()!.dependencies.set(key, "0");
    return c.json({ data: value });
  });
  await app.request("/api/fixture");
  const matching = await app.request("/api/fixture");
  expect(matching.headers.get("X-SPS-Cache")).toBeNull();
  expect(matching.headers.get("X-SPS-Consistency")).toBeNull();
  value = "untracked change";
  expect(await (await app.request("/api/fixture")).json()).toEqual({
    data: value,
  });
  expect(reads).toBe(3);
  expect(runtime.metrics()).toMatchObject({
    shadowMatches: 1,
    shadowMismatches: 1,
    cacheHits: 0,
  });
});

it("preserves the delivery headers on repeated reads of a no-store JSON file", async () => {
  values.clear();
  const key = "public.fixture|id|file";
  const store = {
    status: async () => ({ epoch: "test" }),
    versions: async () => ({ [key]: "0" }),
    covered: async () => true,
  };
  const runtime = createConsistencyRuntime({
    store: store as any,
    verifyAuthorization: async () => {},
  });
  const app = new Hono<IAuthorizationEnv>();
  app.use(runtime.middleware());
  app.use(async (c, next) => {
    c.set(RBAC_PUBLIC_CONTEXT_KEY, true);
    await next();
  });
  app.use(runtime.cache());
  app.get("/api/file-storage/files/test/content", (c) => {
    consistencyContext.getStore()!.dependencies.set(key, "0");
    c.header("Cache-Control", "private, no-store");
    c.header("Content-Security-Policy", "sandbox");
    return c.json({ file: true });
  });
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await app.request("/api/file-storage/files/test/content");
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toContain("no-store");
    expect(response.headers.get("Content-Security-Policy")).toBe("sandbox");
    expect(values.size).toBe(0);
  }
});
