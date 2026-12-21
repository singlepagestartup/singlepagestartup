import {
  consistencyContext,
  registerRecordRoute,
} from "@sps/shared-backend-api";
import { Hono } from "hono";
import { Middleware } from "./index";
import { api as rbacModuleSubjectApi } from "@sps/rbac/models/subject/sdk/server";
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
it.each([
  ["GET", "/40d4ce36-c5c7-4f4e-a932-07d36f5686d8", true, true],
  ["GET", "/40d4ce36-c5c7-4f4e-a932-07d36f5686d8", false, false],
  ["PATCH", "/40d4ce36-c5c7-4f4e-a932-07d36f5686d8", true, false],
  ["GET", "", true, false],
  ["GET", "", false, false],
  ["GET", "/count", true, false],
] as const)(
  "marks a public record only after the Subject confirms %s %s (public=%s)",
  async (method, suffix, isPublic, eligible) => {
    const collection = "/api/test/cache";
    registerRecordRoute(collection);
    const server = new Hono();
    server.use(new Middleware().init());
    server.all("*", (c) => {
      const read = consistencyContext.getStore();
      return c.json({
        marked: !!read?.publicRecord,
        collection: read?.publicCollection,
      });
    });
    jest
      .mocked(rbacModuleSubjectApi.authenticationIsAuthorized)
      .mockResolvedValue({ ok: true, public: isPublic });
    const path = collection + suffix;
    for (let i = 0; i < 2; i++) {
      const response = await consistencyContext.run(
        {
          allowPublicCache: path,
          resources: new Set(),
          dependencies: new Map(),
          complete: true,
          isCovered: async () => true,
        },
        () => server.request(path, { method }),
      );
      expect(await response.json()).toEqual({
        marked: eligible,
        collection:
          isPublic && (suffix === "" || suffix === "/count")
            ? "authorized"
            : undefined,
      });
      expect(response.headers.get("Cache-Control")).toBe(
        eligible ? "no-cache" : "private, no-store",
      );
    }
    expect(
      rbacModuleSubjectApi.authenticationIsAuthorized,
    ).toHaveBeenCalledTimes(2);
  },
);
it("uses the mounted Subject controller for record checks and preserves the principal", async () => {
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
        request:
          suffix === "/not-a-record" ? undefined : dispatchAuthorizationRequest,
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
it("rejects an anonymous request when the permission service denies access", async () => {
  jest
    .mocked(rbacModuleSubjectApi.authenticationIsAuthorized)
    .mockRejectedValue(new Error("Forbidden error. Denied"));
  expect(
    (await app().request("/api/private/records")).status,
  ).toBeGreaterThanOrEqual(400);
});
it("rejects an authenticated caller denied access to the requested resource", async () => {
  jest
    .mocked(rbacModuleSubjectApi.authenticationIsAuthorized)
    .mockRejectedValue(new Error("Forbidden error. Denied"));
  const result = await app().request("/api/private/records", {
    headers: { Authorization: "Bearer denied-test-token" },
  });
  expect(result.status).toBeGreaterThanOrEqual(400);
});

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

it("rejects a missing decision even when the SDK returns without an exception", async () => {
  jest
    .mocked(rbacModuleSubjectApi.authenticationIsAuthorized)
    .mockResolvedValue(undefined);
  const result = await app().request("/api/private/undecided");
  expect(result.status).toBe(403);
});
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

it("rechecks the same record before allowing public response reuse", async () => {
  const route = "/api/test/records";
  registerRecordRoute(route);
  const apiApp = app();
  apiApp.get(route + "/:id", (c) => c.json({ data: {} }));
  const path = route + "/d61b74eb-02c2-42fa-80ba-7889a168a8f3";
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
  expect((await read()).headers.get("Cache-Control")).toBe("no-cache");
  expect((await read()).headers.get("Cache-Control")).toBe("private, no-store");
  expect((await read()).status).toBe(403);
  expect(authorize).toHaveBeenCalledTimes(3);
});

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
        allowedRoutes: [
          {
            regexPath: /^\/api\/test\/ordinary-mutations(?:\/.*)?$/,
            methods: [method],
          },
        ],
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
