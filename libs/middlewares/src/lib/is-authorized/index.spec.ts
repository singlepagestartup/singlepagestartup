import {
  registerRecordRoute,
  createConsistencyRuntime,
} from "@sps/shared-backend-api";
import { RBAC_PUBLIC_CONTEXT_KEY } from "@sps/shared-utils";
import { Hono } from "hono";
import { Middleware } from "./index";
import { api as rbacModuleSubjectApi } from "@sps/rbac/models/subject/sdk/server";
interface IAuthorizationEnv {
  Variables: Record<typeof RBAC_PUBLIC_CONTEXT_KEY, boolean>;
}
jest.mock("@sps/rbac/models/subject/sdk/server", () => ({
  api: { authenticationIsAuthorized: jest.fn() },
}));
function app() {
  const app = new Hono();
  app.use("*", new Middleware().init());
  app.get("/api/host/metadata", (c) => c.json({ data: [] }));
  app.get("/api/private/records", (c) => c.json({ data: [] }));
  return app;
}
beforeEach(() => jest.resetAllMocks());
it("reuses only the guest asset permission for this method while delivery is current", async () => {
  const server = new Hono();
  const path = "/public/file-storage/static/test.webp";
  const status = { epoch: "version-1", cursor: "0", degraded: false };
  const runtime = createConsistencyRuntime({
    publicReads: true,
    verifyAuthorization: async () => {},
    cache: { get: jest.fn(), set: jest.fn(), delByPrefix: jest.fn() },
    store: {
      sql: { listen: async () => ({ unlisten: jest.fn() }) },
      status: async () => status,
      events: async () => [],
      dispatch: async () => 0,
    } as any,
  });
  server.use(runtime.middleware());
  server.use(new Middleware().init());
  server.get(path, (c) => c.text("file"));
  const authorize = jest.mocked(
    rbacModuleSubjectApi.authenticationIsAuthorized,
  );
  authorize
    .mockResolvedValueOnce({ ok: true, public: true })
    .mockRejectedValue(new Error("Forbidden error. Denied"));
  const stop = runtime.start();
  try {
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect((await server.request(path)).status).toBe(200);
    expect((await server.request(path)).status).toBe(200);
    expect(authorize).toHaveBeenCalledTimes(1);
    expect((await server.request(path, { method: "HEAD" })).status).toBe(403);
    const bypassHeaders: Record<string, string>[] = [
      { Authorization: "Bearer user" },
      { Cookie: "session=user" },
      { "Cache-Control": "no-store" },
    ];
    for (const headers of bypassHeaders) {
      expect((await server.request(path, { headers })).status).toBe(403);
    }
    status.degraded = true;
    await runtime.tick();
    expect((await server.request(path)).status).toBe(403);
    status.degraded = false;
    status.epoch = "version-2";
    await runtime.tick();
    expect((await server.request(path)).status).toBe(403);
  } finally {
    stop();
  }
});
it.each([
  ["GET", "/40d4ce36-c5c7-4f4e-a932-07d36f5686d8", true],
  ["GET", "/40d4ce36-c5c7-4f4e-a932-07d36f5686d8", false],
  ["PATCH", "/40d4ce36-c5c7-4f4e-a932-07d36f5686d8", true],
  ["GET", "", true],
  ["GET", "", false],
  ["GET", "/count", true],
  ["GET", "/additional-operation", true],
  ["POST", "/additional-operation", false],
] as const)(
  "forwards the RBAC decision for every %s %s (public=%s)",
  async (method, suffix, isPublic) => {
    const collection = "/api/test/cache";
    registerRecordRoute(collection);
    const server = new Hono<IAuthorizationEnv>();
    server.use(new Middleware().init());
    server.all("*", (c) => c.json({ public: c.get(RBAC_PUBLIC_CONTEXT_KEY) }));
    jest
      .mocked(rbacModuleSubjectApi.authenticationIsAuthorized)
      .mockResolvedValue({ ok: true, public: isPublic });
    for (let i = 0; i < 2; i++) {
      const response = await server.request(collection + suffix, { method });
      expect(await response.json()).toEqual({ public: isPublic });
    }
    expect(
      rbacModuleSubjectApi.authenticationIsAuthorized,
    ).toHaveBeenCalledTimes(2);
  },
);
it("uses the mounted Subject controller for every protected route and preserves the principal", async () => {
  const dispatchAuthorizationRequest = jest.fn();
  const path = "/api/test/records";
  registerRecordRoute(path);
  const id = "40d4ce36-c5c7-4f4e-a932-07d36f5686d8";
  const middleware = new Middleware({ dispatchAuthorizationRequest });
  const app = new Hono();
  app.use(middleware.init());
  app.get("*", (c) => c.json({ ok: true }));
  jest
    .mocked(rbacModuleSubjectApi.authenticationIsAuthorized)
    .mockResolvedValue({ ok: true, public: false });
  for (const suffix of ["", "/" + id, "/not-a-record"]) {
    const response = await app.request(path + suffix, {
      headers: { Authorization: "Bearer reader" },
    });
    expect(response.status).toBe(200);
    expect(
      rbacModuleSubjectApi.authenticationIsAuthorized,
    ).toHaveBeenLastCalledWith(
      expect.objectContaining({
        request: dispatchAuthorizationRequest,
        options: {
          headers: expect.objectContaining({ Authorization: "reader" }),
        },
      }),
    );
  }
});
it("checks Host collections with ordinary variant filters", async () => {
  jest
    .mocked(rbacModuleSubjectApi.authenticationIsAuthorized)
    .mockResolvedValue({ ok: true, public: true });
  const result = await app().request(
    "/api/host/metadata?filters[and][0][column]=variant&filters[and][0][method]=eq&filters[and][0][value]=hidden",
  );
  expect(result.status).toBe(200);
  expect(rbacModuleSubjectApi.authenticationIsAuthorized).toHaveBeenCalledTimes(
    1,
  );
});
it("checks the requested GET permission rather than a collection POST permission", async () => {
  jest
    .mocked(rbacModuleSubjectApi.authenticationIsAuthorized)
    .mockResolvedValue({ ok: true, public: false });
  const result = await app().request("/api/private/records", {
    headers: { Authorization: "Bearer reader-test-token" },
  });
  expect(result.status).toBe(200);
  expect(rbacModuleSubjectApi.authenticationIsAuthorized).toHaveBeenCalledWith(
    expect.objectContaining({
      params: {
        permission: {
          route: "/api/private/records",
          method: "GET",
          type: "HTTP",
        },
      },
    }),
  );
});
it.each([
  [403, "Forbidden error. Denied", {}],
  [403, "Forbidden error. Denied", { Authorization: "Bearer denied-token" }],
  [
    401,
    "Authentication error. Token revoked",
    { Authorization: "Bearer revoked-token" },
  ],
  [500, "Internal error. Authorization service failed", {}],
] as const)(
  "returns %i with private cache control when authorization fails: %s",
  async (status, message, headers) => {
    jest
      .mocked(rbacModuleSubjectApi.authenticationIsAuthorized)
      .mockRejectedValue(new Error(message));
    const result = await app().request("/api/private/records", { headers });
    expect(result.status).toBe(status);
    expect(result.headers.get("Cache-Control")).toBe("private, no-store");
  },
);

it.each(["missing", "%0A", "%0D", "%E2%80%A8", "%E2%80%A9"])(
  "checks authorization before not-found handling for a private path containing %s",
  async (segment) => {
    jest
      .mocked(rbacModuleSubjectApi.authenticationIsAuthorized)
      .mockRejectedValue(new Error("Forbidden error. Denied"));

    const result = await app().request(`/api/private/${segment}/unknown`);

    expect(result.status).toBe(403);
    expect(
      rbacModuleSubjectApi.authenticationIsAuthorized,
    ).toHaveBeenCalledTimes(1);
    expect(
      rbacModuleSubjectApi.authenticationIsAuthorized,
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        params: {
          permission: {
            route: expect.stringContaining("/api/private/"),
            method: "GET",
            type: "HTTP",
          },
        },
      }),
    );
  },
);

it.each([undefined, { ok: true }, { ok: true, public: "false" }])(
  "rejects an incomplete authorization decision %p",
  async (decision) => {
    jest
      .mocked(rbacModuleSubjectApi.authenticationIsAuthorized)
      .mockResolvedValue(
        decision as Awaited<
          ReturnType<typeof rbacModuleSubjectApi.authenticationIsAuthorized>
        >,
      );
    const result = await app().request("/api/private/undecided");
    expect(result.status).toBe(403);
    expect(result.headers.get("Cache-Control")).toBe("private, no-store");
  },
);
it("returns not-found after authorization allows an unknown private path", async () => {
  jest
    .mocked(rbacModuleSubjectApi.authenticationIsAuthorized)
    .mockResolvedValue({ ok: true, public: false });

  const result = await app().request("/api/private/authorized-missing");

  expect(result.status).toBe(404);
  expect(rbacModuleSubjectApi.authenticationIsAuthorized).toHaveBeenCalledTimes(
    1,
  );
});

it("rechecks the same route for changed RBAC decisions", async () => {
  const apiApp = app();
  const path = "/api/private/records";
  const authorize = jest.mocked(
    rbacModuleSubjectApi.authenticationIsAuthorized,
  );
  authorize
    .mockResolvedValueOnce({ ok: true, public: true })
    .mockResolvedValueOnce({ ok: true, public: false })
    .mockRejectedValueOnce(new Error("Forbidden error. Denied"));
  const read = () =>
    apiApp.request(path, {
      headers: { Authorization: "Bearer reader-test-token" },
    });
  expect((await read()).status).toBe(200);
  expect((await read()).status).toBe(200);
  expect((await read()).status).toBe(403);
  expect(authorize).toHaveBeenCalledTimes(3);
});

it("keeps the OAuth callback and authorization endpoint accessible before RBAC", async () => {
  const apiApp = new Hono();
  apiApp.use(new Middleware().init());
  const authorizationPath = "/api/rbac/subjects/authentication/is-authorized";
  const callbackPath =
    "/api/rbac/subjects/authentication/oauth/google/callback";
  apiApp.get(authorizationPath, (c) => c.json({ ok: true }));
  apiApp.get(callbackPath, (c) => c.json({ ok: true }));
  const authorize = jest.mocked(
    rbacModuleSubjectApi.authenticationIsAuthorized,
  );
  authorize.mockRejectedValue(new Error("Forbidden error. Denied"));

  expect((await apiApp.request(authorizationPath)).status).toBe(200);
  expect(
    (await apiApp.request(callbackPath + "?code=provider-code")).status,
  ).toBe(200);
  expect(authorize).not.toHaveBeenCalled();
});

it("checks a custom route even if constructor options used to exempt it", async () => {
  const route = "/api/test/exempt";
  registerRecordRoute(route);
  const apiApp = new Hono<IAuthorizationEnv>();
  apiApp.use(
    new Middleware({
      allowedRoutes: [{ regexPath: /^\/api\/test\/exempt$/, methods: ["GET"] }],
    }).init(),
  );
  const handler = jest.fn();
  apiApp.get(route, (c) => {
    handler();
    return c.json({ public: c.get(RBAC_PUBLIC_CONTEXT_KEY) });
  });
  const authorize = jest.mocked(
    rbacModuleSubjectApi.authenticationIsAuthorized,
  );

  authorize
    .mockRejectedValueOnce(new Error("Forbidden error. Denied"))
    .mockResolvedValueOnce({ ok: true, public: true });

  expect((await apiApp.request(route)).status).toBe(403);
  expect(handler).not.toHaveBeenCalled();
  const response = await apiApp.request(route);
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ public: true });
  expect(handler).toHaveBeenCalledTimes(1);
  expect(authorize).toHaveBeenCalledTimes(2);
});

const subject = "/api/rbac/subjects/40d4ce36-c5c7-4f4e-a932-07d36f5686d8";
const recordId = "3f2504e0-4f89-11d3-9a0c-0305e82c3301";

it.each([
  ["GET", subject + "/file-storage-module/files/" + recordId + "/content"],
  ["HEAD", subject + "/file-storage-module/files/" + recordId + "/content"],
  ["POST", subject + "/blog-module/articles"],
  ["GET", subject + "/crm-module/workspace/orders"],
  ["POST", subject + "/crm-module/workspace/command"],
  ["GET", "/api/host/pages/find-by-url"],
  ["GET", "/api/host/pages/content"],
  ["POST", "/api/host/pages/seo-preview"],
  ["POST", "/api/host/pages/seo-preview/page"],
  ["POST", "/api/host/pages/indexing"],
  ["GET", "/api/rbac/subjects/diagnostics/events"],
  ["GET", "/api/rbac/subjects/diagnostics/events/" + recordId],
  ["GET", "/api/rbac/subjects/diagnostics/summary"],
  ["HEAD", "/api/rbac/subjects/diagnostics/events"],
  ["POST", "/api/agent/agents/diagnostics-purge-expired"],
])(
  "requires permission for %s %s before the controller runs",
  async (method, route) => {
    const apiApp = new Hono();
    apiApp.use(new Middleware().init());
    const authorize = jest.mocked(
      rbacModuleSubjectApi.authenticationIsAuthorized,
    );
    const controller = jest.fn();
    apiApp.all(route, (c) => {
      controller();
      return c.json({ ok: true });
    });

    authorize
      .mockRejectedValueOnce(new Error("Forbidden error. Denied"))
      .mockResolvedValueOnce({ ok: true, public: false })
      .mockRejectedValueOnce(new Error("Forbidden error. Access revoked"));
    const request = () => apiApp.request(route, { method });

    const denied = await request();
    expect(denied.status).toBe(403);
    expect(denied.headers.get("Cache-Control")).toBe("private, no-store");
    expect(controller).not.toHaveBeenCalled();
    expect((await request()).status).toBe(200);
    const revoked = await request();
    expect(revoked.status).toBe(403);
    expect(revoked.headers.get("Cache-Control")).toBe("private, no-store");
    expect(authorize).toHaveBeenCalledTimes(3);
    expect(authorize).toHaveBeenLastCalledWith(
      expect.objectContaining({
        params: { permission: { route, method, type: "HTTP" } },
      }),
    );
    expect(controller).toHaveBeenCalledTimes(1);
  },
);

it.each([
  ["POST", ""],
  ["POST", "/bulk"],
  ["POST", "/find-or-create"],
  ["PATCH", "/bulk"],
  ["PATCH", "/40d4ce36-c5c7-4f4e-a932-07d36f5686d8"],
  ["DELETE", "/40d4ce36-c5c7-4f4e-a932-07d36f5686d8"],
])(
  "authorizes every ordinary %s %s mutation on every request after a grant changes",
  async (method, suffix) => {
    const collection = "/api/test/ordinary-mutations";
    registerRecordRoute(collection);
    const dispatchAuthorizationRequest = jest.fn();
    const apiApp = new Hono();
    apiApp.use(
      new Middleware({
        dispatchAuthorizationRequest,
      }).init(),
    );
    apiApp.all("*", (context) => context.json({ ok: true }));
    const authorize = jest.mocked(
      rbacModuleSubjectApi.authenticationIsAuthorized,
    );
    authorize
      .mockResolvedValueOnce({ ok: true, public: false })
      .mockRejectedValueOnce(new Error("Forbidden error. Denied"));
    const request = () =>
      apiApp.request(collection + suffix, {
        method,
        headers: { Authorization: "Bearer token" },
      });
    expect((await request()).status).toBe(200);
    expect((await request()).status).toBe(403);
    expect(authorize).toHaveBeenCalledTimes(2);
    expect(authorize).toHaveBeenLastCalledWith(
      expect.objectContaining({ request: dispatchAuthorizationRequest }),
    );
  },
);

describe("deleted record permissions before public response caching", () => {
  const collection = "/api/test/deleted-records";
  const id = "40d4ce36-c5c7-4f4e-a932-07d36f5686d8";
  const authorize = jest.mocked(
    rbacModuleSubjectApi.authenticationIsAuthorized,
  );
  function server() {
    registerRecordRoute(collection);
    const app = new Hono<{
      Variables: { deletedRecordRoute?: string; deletedRecordAction?: string };
    }>();
    app.use(new Middleware().init());
    app.all("*", (c) =>
      c.json({
        route: c.get("deletedRecordRoute"),
        action: c.get("deletedRecordAction"),
      }),
    );
    return app;
  }

  it.each([
    ["GET", "?deleted=only", "/deleted", undefined],
    ["GET", "/count?deleted=only", "/deleted", undefined],
    ["GET", "/" + id + "?deleted=only", "/deleted", undefined],
    ["POST", "/" + id + "/restore", "/" + id + "/restore", "restore"],
    ["DELETE", "/" + id + "/destroy", "/" + id + "/destroy", "destroy"],
  ] as const)(
    "checks a private permission for %s %s",
    async (method, suffix, permission, action) => {
      const app = server();
      authorize
        .mockResolvedValueOnce({ ok: true, public: true })
        .mockResolvedValueOnce({ ok: true, public: false });
      const denied = await app.request(collection + suffix, { method });
      expect(denied.status).toBe(403);
      const allowed = await app.request(collection + suffix, {
        method,
        headers: { Authorization: "Bearer role-holder" },
      });
      expect(authorize).toHaveBeenLastCalledWith(
        expect.objectContaining({
          params: {
            permission: {
              route: collection + permission,
              method,
              type: "HTTP",
            },
          },
        }),
      );
      expect(allowed.status).toBe(200);
      expect(allowed.headers.get("cache-control")).toContain("no-store");
      expect(await allowed.json()).toEqual(
        action ? { action } : { route: collection },
      );
    },
  );

  it.each([
    ["GET", "/deleted", 404],
    ["GET", "?deleted=all", 400],
    ["GET", "?filters[deleted]=only", 400],
    ["GET", "?deleted=only&deleted=only", 400],
    ["GET", "/populate?deleted=only", 400],
    ["PATCH", "/" + id + "?deleted=only", 400],
    ["DELETE", "/invalid/destroy", 400],
    ["GET", "/" + id + "/restore", 400],
  ] as const)(
    "rejects an invalid %s %s before authorization",
    async (method, suffix, status) => {
      const response = await server().request(collection + suffix, { method });
      expect(response.status).toBe(status);
      expect(authorize).not.toHaveBeenCalled();
    },
  );
});
