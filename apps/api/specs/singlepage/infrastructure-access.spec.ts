/**
 * BDD Suite: API infrastructure routes.
 * Given a mounted API with a three-write budget and an unavailable KV store
 * When a guest reads an asset, checks consistency or exhausts the write budget
 * Then RBAC gates access, excess writes get 429 and reads stay independent.
 */
import { Hono, type Context, type Next } from "hono";
import { Handler as PublicAsset } from "@sps/file-storage/models/file/backend/app/api/src/lib/controller/startup/public-asset";
import { api as broadcastModuleChannelApi } from "@sps/broadcast/models/channel/sdk/server";
import { websocketManager } from "@sps/backend-utils";

const mockGrants = new Set<string>();
const mockDispatch = jest.fn(async (url: URL, init: RequestInit) => {
  const headers = new Headers(init.headers);
  if (headers.get("X-RBAC-SECRET-KEY") === "infrastructure-test-secret") {
    return Response.json({ data: { ok: true, public: false } });
  }
  const method = url.searchParams.get("permission[method]");
  const path = url.searchParams.get("permission[route]");
  if (mockGrants.has(`${method} ${path}`)) {
    return Response.json({ data: { ok: true, public: true } });
  }
  return Response.json(
    { error: "Permission error. Missing grant" },
    { status: 403 },
  );
});
const mockAsset = jest.fn(
  async (_name: string) => new Blob(["public bytes"], { type: "text/plain" }),
);
const mockCheck = jest.fn(async () => ({ refs: [], renewedRefs: [] }));
const mockDiagnostics = jest.fn(async () => ({ epoch: "fixture" }));
const mockClearCache = jest.fn(async () => {});
const mockCacheRead = jest.fn();
const mockIncrement = jest.fn(async () => {
  throw new Error("Counter unavailable");
});
const mockEmptyApi = () => ({ app: { hono: new Hono() } });

jest.mock("@hono/bun", () => ({
  upgradeWebSocket: () => (c: Context) => c.text("Upgrade required", 426),
}));
jest.mock("nanoid", () => ({ nanoid: () => "infrastructure-request" }));
jest.mock("@sps/providers-kv", () => ({
  Provider: jest.fn(() => ({ incr: mockIncrement, get: async () => null })),
}));
jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  API_CORS_ALLOWED_ORIGINS: "https://host.example",
  BUG_SERVICE_TELEGRAM_BOT_TOKEN: undefined,
  RBAC_SECRET_KEY: "infrastructure-test-secret",
  RBAC_RATE_LIMIT_ENABLED: true,
  API_RATE_LIMIT_BURST_PER_ADDRESS: 3,
  MIDDLEWARE_HTTP_CACHE: "true",
}));
jest.mock("@sps/shared-backend-api", () => ({
  ...jest.requireActual("@sps/shared-backend-api"),
  createConsistencyRuntime: () => ({
    middleware: () => async (_c: Context, next: Next) => next(),
    cache: () => async (_c: Context, next: Next) => {
      mockCacheRead();
      await next();
    },
    check: mockCheck,
    metrics: () => ({ connections: 0 }),
    store: { diagnostics: mockDiagnostics },
    clearCache: mockClearCache,
  }),
}));
jest.mock("../../content-modules", () => ({ contentModules: {} }));
jest.mock("@sps/agent/backend/app/api", () => mockEmptyApi());
jest.mock("@sps/analytic/backend/app/api", () => mockEmptyApi());
jest.mock("@sps/host/backend/app/api", () => mockEmptyApi());
jest.mock("@sps/startup/backend/app/api", () => mockEmptyApi());
jest.mock("@sps/crm/backend/app/api", () => mockEmptyApi());
jest.mock("@sps/ecommerce/backend/app/api", () => mockEmptyApi());
jest.mock("@sps/billing/backend/app/api", () => mockEmptyApi());
jest.mock("@sps/notification/backend/app/api", () => mockEmptyApi());
jest.mock("@sps/blog/backend/app/api", () => mockEmptyApi());
jest.mock("@sps/website-builder/backend/app/api", () => mockEmptyApi());
jest.mock("@sps/broadcast/backend/app/api", () => mockEmptyApi());
jest.mock("@sps/social/backend/app/api", () => mockEmptyApi());
jest.mock("@sps/knowledge/backend/app/api", () => mockEmptyApi());
jest.mock("@sps/rbac/backend/app/api", () => ({
  app: {
    hono: new Hono(),
    dispatchAuthorizationRequest: mockDispatch,
    resolveSubjectId: jest.fn(),
    configureRecordAccess: () => async (_c: Context, next: Next) => next(),
  },
  rbacHttpCacheExcludeRoutes: [],
}));
jest.mock("@sps/file-storage/backend/app/api", () => {
  const publicFiles = new Hono();
  const asset = new PublicAsset({ openPublicAsset: mockAsset } as never);
  publicFiles.on(["GET", "HEAD"], "/:name{.+}", (c) => asset.execute(c));
  return { app: { publicFiles, hono: new Hono() } };
});

import { app } from "../../app";

beforeEach(() => {
  jest.clearAllMocks();
  mockGrants.clear();
});

afterEach(() => {
  jest.restoreAllMocks();
});

it.each(["/public/site.txt", "/public/file-storage/static/site.txt"])(
  "checks the %s asset permission and separates GET from HEAD",
  async (path) => {
    expect((await app.request(path)).status).toBe(403);
    expect(mockAsset).not.toHaveBeenCalled();
    mockGrants.add(`GET ${path}`);
    const response = await app.request(path);
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("public bytes");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");

    expect((await app.request(path, { method: "HEAD" })).status).toBe(403);
    mockGrants.add(`HEAD ${path}`);
    const head = await app.request(path, { method: "HEAD" });
    expect(head.status).toBe(200);
    expect(await head.text()).toBe("");

    mockAsset.mockClear();
    mockGrants.clear();
    expect((await app.request(path)).status).toBe(403);
    expect((await app.request(path, { method: "HEAD" })).status).toBe(403);
    expect(mockAsset).not.toHaveBeenCalled();
    expect(mockIncrement).not.toHaveBeenCalled();
    expect(mockCacheRead).not.toHaveBeenCalled();
  },
);

it("gates lease checks and socket upgrades without running mutation effects or the cache", async () => {
  const observe = jest
    .spyOn(broadcastModuleChannelApi, "find")
    .mockResolvedValue([]);
  const broadcast = jest
    .spyOn(websocketManager, "broadcastMessage")
    .mockImplementation(() => {});
  const check = () =>
    app.request("/api/consistency/check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refs: [] }),
    });
  const socket = () =>
    app.request("/ws/revalidation", {
      headers: { Upgrade: "websocket" },
    });
  expect((await check()).status).toBe(403);
  expect((await socket()).status).toBe(403);
  expect(mockCheck).not.toHaveBeenCalled();

  mockGrants.add("POST /api/consistency/check");
  mockGrants.add("GET /ws/revalidation");
  expect((await check()).status).toBe(200);
  expect(mockCheck).toHaveBeenCalledTimes(1);
  expect((await socket()).status).toBe(426);

  mockGrants.clear();
  expect((await check()).status).toBe(403);
  expect((await socket()).status).toBe(403);
  expect(mockCheck).toHaveBeenCalledTimes(1);
  expect(observe).not.toHaveBeenCalled();
  expect(broadcast).not.toHaveBeenCalled();
  expect(mockCacheRead).not.toHaveBeenCalled();
});

it.each([
  ["/api/consistency/status", mockDiagnostics],
  ["/api/http-cache/clear", mockClearCache],
] as const)(
  "keeps %s behind RBAC and the operator credential",
  async (path, operation) => {
    expect((await app.request(path)).status).toBe(403);
    expect(operation).not.toHaveBeenCalled();
    mockGrants.add(`GET ${path}`);
    expect((await app.request(path)).status).toBe(401);
    expect(operation).not.toHaveBeenCalled();
    const operator = await app.request(path, {
      headers: { "X-RBAC-SECRET-KEY": "infrastructure-test-secret" },
    });
    expect(operator.status).toBe(200);
    expect(operation).toHaveBeenCalledTimes(1);
    expect(mockCacheRead).not.toHaveBeenCalled();
  },
);

it("answers CORS preflight without a route grant or controller execution", async () => {
  const response = await app.request("/api/consistency/check", {
    method: "OPTIONS",
    headers: {
      Origin: "https://host.example",
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "Content-Type,Authorization",
    },
  });
  expect(response.status).toBe(204);
  expect(response.headers.get("Access-Control-Allow-Origin")).toBe(
    "https://host.example",
  );
  expect(mockDispatch).not.toHaveBeenCalled();
  expect(mockCheck).not.toHaveBeenCalled();
});

it("limits new write routes in memory before RBAC and keeps reads independent", async () => {
  jest.spyOn(Date, "now").mockReturnValue(120_000);
  const request = (method: string) =>
    app.request(
      "/api/future",
      { method },
      { requestIP: () => ({ address: "203.0.113.73" }) },
    );
  for (const method of ["PUT", "PATCH", "DELETE"]) {
    expect((await request(method)).status).toBe(403);
  }
  const denied = await request("POST");
  expect(denied.status).toBe(429);
  expect(Number(denied.headers.get("Retry-After"))).toBeGreaterThan(0);
  expect((await request("GET")).status).toBe(403);
  expect(mockIncrement).not.toHaveBeenCalled();
});
