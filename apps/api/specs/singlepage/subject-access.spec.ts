/**
 * BDD Suite for Subject access through the API.
 * Given private and published Subjects
 * When a guest, an authenticated caller or an operator requests a record
 * Then the response respects the caller's permissions and current session.
 */
import { Hono } from "hono";
import { sign } from "hono/jwt";
import { HTTPException } from "hono/http-exception";
import { registerRecordRoute } from "@sps/shared-backend-api";
import { route as subjectRoute } from "@sps/rbac/models/subject/sdk/model";
import { Configuration } from "@sps/rbac/models/subject/backend/app/api/src/lib/configuration";
import { Service as IsAuthorized } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/singlepage/is-authorized";
import { IsAuthorizedMiddleware } from "@sps/middlewares";
import { Controller } from "@sps/rbac/models/subject/backend/app/api/src/lib/controller/singlepage";

const globalAuthorization = jest.fn();
jest.mock("hono/bun", () => ({ createBunWebSocket: jest.fn() }));
jest.mock("nanoid", () => ({ nanoid: () => "subject-read-request" }));
jest.mock("@sps/rbac/models/subject/backend/app/api/src/lib/service", () => ({
  Service: class {},
}));
jest.mock("@sps/providers-kv", () => ({ Provider: jest.fn() }));
jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  RBAC_JWT_SECRET: "subject-read-test-secret",
  RBAC_SECRET_KEY: "subject-read-operator-secret",
}));

const ownerId = "12e8b826-d129-411b-a117-21db4c8a194c";
const otherId = "24e8b826-d129-411b-a117-21db4c8a194c";
const jwtSecret = "subject-read-test-secret";

interface IFixtureProps {
  tokensValidAfter?: Date | null;
  exists?: boolean;
}

function fixture(props: IFixtureProps = {}) {
  registerRecordRoute(subjectRoute);
  const subject = (id: string) => ({
    id,
    variant: "default",
    slug: "test-subject",
    createdAt: new Date(0),
    updatedAt: new Date(0),
    tokensValidAfter: props.tokensValidAfter ?? null,
    agentServicesSelections: { private: "selection" },
    socialThreadReadCursors: { private: "cursor" },
    socialThreadReadsSince: new Date(),
  });
  const repository = {
    configuration: new Configuration().getConfiguration(),
    findFirstByField: async (_field: string, id: string) =>
      props.exists === false ? undefined : subject(id),
  };
  const permission = {
    resolveByRoute: jest.fn().mockResolvedValue({}),
    isSensitiveRoute: jest.fn().mockResolvedValue(true),
    resolveRootPermission: jest.fn(),
  };
  const grants = { find: jest.fn().mockResolvedValue([]) };
  const roles = { find: jest.fn().mockResolvedValue([]) };
  const authorization = new IsAuthorized(repository as never, {
    permission,
    rolesToPermissions: grants,
    subjectsToRoles: roles,
  });
  const service = {
    repository,
    findById: jest.fn(async ({ id }: { id: string }) => subject(id)),
    update: jest.fn(async ({ id }: { id: string }) => subject(id)),
    isAuthorized: jest.fn((input: Parameters<IsAuthorized["execute"]>[0]) =>
      authorization.execute(input),
    ),
  };
  const controller = new Controller(
    service as unknown as ConstructorParameters<typeof Controller>[0],
  );
  const app = new Hono();
  app.onError((error, c) => {
    if (!(error instanceof HTTPException)) throw error;
    return c.json({ error: error.message }, error.status);
  });
  globalAuthorization.mockImplementation((url: URL, init: RequestInit) =>
    app.request(url.pathname + url.search, init),
  );
  app.use(
    new IsAuthorizedMiddleware({
      dispatchAuthorizationRequest: globalAuthorization,
    }).init(),
  );
  const subjects = new Hono();
  for (const route of controller.httpRoutes) {
    for (const middleware of route.middlewares || []) {
      subjects.use(route.path, middleware);
    }
    subjects.on(route.method, route.path, route.handler);
  }
  app.route("/api/rbac/subjects", subjects);
  return { app, service, permission, grants, roles };
}

async function token(props: Record<string, unknown> = {}) {
  return sign(
    {
      subject: { id: ownerId },
      typ: "access",
      iat: Math.floor(Date.now() / 1000) - 1,
      exp: Math.floor(Date.now() / 1000) + 60,
      ...props,
    },
    jwtSecret,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
});

it("lets a guest read its own Subject with an access header", async () => {
  const { app, service } = fixture();
  const jwt = await token();
  const headers = { Authorization: `Bearer ${jwt}` };
  const response = await app.request(
    `/api/rbac/subjects/${ownerId}?filters[or][0][column]=id&filters[or][0][method]=eq&filters[or][0][value]=${otherId}`,
    { headers },
  );

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    data: {
      id: ownerId,
      variant: "default",
      slug: "test-subject",
      createdAt: new Date(0).toISOString(),
      updatedAt: new Date(0).toISOString(),
    },
  });
  expect(service.findById).toHaveBeenCalledWith({ id: ownerId });
  expect(service.isAuthorized).toHaveBeenCalledTimes(1);
  expect(globalAuthorization).toHaveBeenCalledTimes(1);
});

it.each(["PATCH", "DELETE", "HEAD"])(
  "keeps self-read access out of %s",
  async (method) => {
    const { app, service } = fixture();
    const response = await app.request(subjectRoute + "/" + ownerId, {
      method,
      headers: { Authorization: "Bearer " + (await token()) },
    });
    expect(response.status).toBe(403);
    expect(service.update).not.toHaveBeenCalled();
    expect(service.findById).not.toHaveBeenCalled();
  },
);

it("rejects a foreign Subject before reading its data", async () => {
  const { app, service } = fixture();
  const jwt = await token();
  const response = await app.request(`/api/rbac/subjects/${otherId}`, {
    headers: { Authorization: `Bearer ${jwt}` },
  });

  expect(response.status).toBe(403);
  expect(service.findById).not.toHaveBeenCalled();
  expect(service.isAuthorized).toHaveBeenCalledWith({
    permission: {
      route: `/api/rbac/subjects/${otherId}`,
      method: "GET",
      type: "HTTP",
    },
    authorization: { value: jwt },
  });
});

it("serves only the public fields of an explicitly published Subject and closes it after a role is bound", async () => {
  const { app, permission, grants, roles } = fixture();
  const path = subjectRoute + "/" + otherId;
  permission.resolveByRoute.mockResolvedValue({
    permission: { id: "record", path },
  });
  const response = await app.request(path);
  expect(response.status).toBe(200);
  expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  expect(await response.json()).toEqual({
    data: {
      id: otherId,
      variant: "default",
      slug: "test-subject",
      createdAt: new Date(0).toISOString(),
      updatedAt: new Date(0).toISOString(),
    },
  });
  grants.find.mockResolvedValue([{ roleId: "reader" }]);
  expect((await app.request(path)).status).toBe(403);
  const headers = { Authorization: "Bearer " + (await token()) };
  expect((await app.request(path, { headers })).status).toBe(403);
  roles.find.mockResolvedValue([{ roleId: "reader" }]);
  expect((await app.request(path, { headers })).status).toBe(200);
  roles.find.mockResolvedValue([]);
  expect((await app.request(path, { headers })).status).toBe(403);
});

it("preserves root access to another Subject without a record grant", async () => {
  const { app, service, permission, grants, roles } = fixture();
  permission.resolveByRoute.mockResolvedValue({
    rootPermission: { id: "root", path: "*", method: "*" },
  });
  grants.find.mockResolvedValue([{ roleId: "admin" }]);
  roles.find.mockResolvedValue([{ roleId: "admin" }]);
  const response = await app.request(subjectRoute + "/" + otherId, {
    headers: { Authorization: "Bearer " + (await token()) },
  });
  expect(response.status).toBe(200);
  expect(service.findById).toHaveBeenCalledWith({ id: otherId });
});

it.each([
  ["missing", 403],
  ["forged", 401],
  ["expired", 401],
  ["no-subject", 401],
  ["wrong-secret", 400],
  ["cookie-jwt", 403],
  ["cookie-secret", 403],
] as const)(
  "rejects %s credentials before reading a Subject",
  async (scenario, status) => {
    const { app, service } = fixture();
    const headers: Record<string, string> = {};
    if (scenario === "cookie-jwt") {
      headers.Cookie = `rbac.subject.jwt=${await token()}`;
    }
    if (scenario === "cookie-secret") {
      headers.Cookie = "rbac.secret-key=subject-read-operator-secret";
    }
    if (scenario === "forged") {
      headers.Authorization = `Bearer ${await sign({ subject: { id: ownerId } }, "another-secret")}`;
    }
    if (scenario === "expired") {
      headers.Authorization = `Bearer ${await token({ exp: Math.floor(Date.now() / 1000) - 60 })}`;
    }
    if (scenario === "no-subject") {
      headers.Authorization = `Bearer ${await token({ subject: {} })}`;
    }
    if (scenario === "wrong-secret") {
      headers["X-RBAC-SECRET-KEY"] = "wrong-secret";
    }
    const response = await app.request(`/api/rbac/subjects/${ownerId}`, {
      headers,
    });

    expect(response.status).toBe(status);
    expect(service.findById).not.toHaveBeenCalled();
    expect(globalAuthorization).toHaveBeenCalled();
  },
);

it.each(["header", "cookie"])(
  "rejects a refresh token in a %s before reading its own Subject",
  async (transport) => {
    const { app, service } = fixture();
    const refresh = await token({ typ: "refresh" });
    const headers: Record<string, string> =
      transport === "header"
        ? { Authorization: `Bearer ${refresh}` }
        : { Cookie: `rbac.subject.jwt=${refresh}` };

    const response = await app.request(`/api/rbac/subjects/${ownerId}`, {
      headers,
    });

    expect(response.status).toBe(transport === "header" ? 401 : 403);
    expect(service.findById).not.toHaveBeenCalled();
    expect(globalAuthorization).toHaveBeenCalled();
  },
);

it("rejects a previously accepted bearer token after logout", async () => {
  const state: IFixtureProps = { tokensValidAfter: null };
  const { app, service } = fixture(state);
  const access = await token();
  const headers = { Authorization: `Bearer ${access}` };
  const first = await app.request(`/api/rbac/subjects/${ownerId}`, {
    headers,
  });
  expect(first.status).toBe(200);

  state.tokensValidAfter = new Date();
  service.findById.mockClear();
  const revoked = await app.request(`/api/rbac/subjects/${ownerId}`, {
    headers,
  });

  expect(revoked.status).toBe(401);
  expect(await revoked.text()).toContain("Token revoked");
  expect(service.findById).not.toHaveBeenCalled();
  expect(globalAuthorization).toHaveBeenCalled();
});

it("rejects an access token whose Subject no longer exists", async () => {
  const { app, service } = fixture({ exists: false });
  const response = await app.request(`/api/rbac/subjects/${ownerId}`, {
    headers: { Authorization: `Bearer ${await token()}` },
  });

  expect(response.status).toBe(401);
  expect(service.findById).not.toHaveBeenCalled();
  expect(globalAuthorization).toHaveBeenCalled();
});

it("preserves operator reads without a session JWT", async () => {
  const { app, service } = fixture();
  const response = await app.request(`/api/rbac/subjects/${otherId}`, {
    headers: { "X-RBAC-SECRET-KEY": "subject-read-operator-secret" },
  });

  expect(response.status).toBe(200);
  expect(service.findById).toHaveBeenCalledWith({ id: otherId });
  expect(service.isAuthorized).not.toHaveBeenCalled();
});

it.each(["/", "/count"])(
  "keeps the Subject %s read behind global RBAC",
  async (path) => {
    const { app, service } = fixture();
    const response = await app.request(`/api/rbac/subjects${path}`);
    expect(response.status).toBe(403);
    expect(globalAuthorization).toHaveBeenCalled();
    expect(service.findById).not.toHaveBeenCalled();
  },
);

it("leaves authorized mutations to their existing route handlers", async () => {
  const { app, service } = fixture();
  service.isAuthorized.mockResolvedValueOnce({ ok: true, public: false });
  const body = new FormData();
  body.set("data", JSON.stringify({ slug: "updated-subject" }));
  const response = await app.request(`/api/rbac/subjects/${otherId}`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${await token()}` },
    body,
  });
  expect(response.status).toBe(200);
  expect(globalAuthorization).toHaveBeenCalled();
  expect(service.isAuthorized).toHaveBeenCalledTimes(1);
  expect(service.update).toHaveBeenCalledWith({
    id: otherId,
    data: { slug: "updated-subject" },
  });
});
