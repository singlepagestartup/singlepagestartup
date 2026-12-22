/**
 * BDD Suite: Public reads on record creation.
 * Given: concurrent collection writes with different visibility choices.
 * When: an administrator sets publicRead for a new record.
 * Then: only that request and its target collection receive the choice.
 */
import { Hono } from "hono";
import { sign } from "hono/jwt";
import {
  recordCreationRouteFor,
  registerRecordRoute,
  type IRepositoryConfiguration,
} from "@sps/shared-backend-api";
import { RBAC_PRIVILEGED_CONTEXT_KEY } from "@sps/shared-utils";
import { Middleware } from "./index";

jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  RBAC_JWT_SECRET: "record-test-key",
  RBAC_JWT_TOKEN_LIFETIME_IN_SECONDS: 300,
}));

jest.mock("@sps/backend-utils", () => ({
  ...jest.requireActual("@sps/backend-utils"),
  verifyJwt: (token: string, secret: string) =>
    jest.requireActual("hono/jwt").verify(token, secret, "HS256"),
}));

const route = "/api/test/articles";
const second = "/api/test/labels";
const automatic = { recordRoute: route } as IRepositoryConfiguration;
const manual = {} as IRepositoryConfiguration;
const sensitive = { sensitive: true } as IRepositoryConfiguration;
const other = { recordRoute: second } as IRepositoryConfiguration;

const authenticationMe = jest.fn();
const hasRootPermission = jest.fn();

function application(operator = true) {
  registerRecordRoute(route, automatic);
  registerRecordRoute(route, manual);
  registerRecordRoute(route, sensitive);
  registerRecordRoute(second, other);
  const app = new Hono<{
    Variables: { [RBAC_PRIVILEGED_CONTEXT_KEY]: boolean };
  }>();
  app.use(async (c, next) => {
    if (operator) c.set(RBAC_PRIVILEGED_CONTEXT_KEY, true);
    await next();
  });
  app.use(
    new Middleware().init({
      authenticationMe,
      hasRootPermission,
    }),
  );
  app.post(route, async (c) => {
    await Promise.resolve();
    return c.json(
      [automatic, manual, sensitive, other].map(recordCreationRouteFor),
    );
  });
  return app;
}

it("isolates concurrent create choices, nested repositories and default writes", async () => {
  const app = application();
  const results = await Promise.all(
    ["?publicRead=false", "?publicRead=true", ""].map(async (query) =>
      (await app.request(route + query, { method: "POST" })).json(),
    ),
  );
  expect(results).toEqual([
    [null, null, null, second],
    [route, route, route, second],
    [route, null, null, second],
  ]);
  expect(recordCreationRouteFor(manual)).toBeUndefined();
});

it("rejects a caller without an access token before applying the choice", async () => {
  const result = await application(false).request(route + "?publicRead=true", {
    method: "POST",
  });
  expect(result.status).toBe(401);
});

it("checks the signed-in Subject's current root grant on every explicit choice", async () => {
  const iat = Math.floor(Date.now() / 1000);
  const token = await sign(
    { iat, exp: iat + 300, subject: { id: "reader" } },
    "record-test-key",
  );
  const headers = { Authorization: `Bearer ${token}` };
  const app = application(false);
  authenticationMe.mockResolvedValue({
    authenticated: true,
    variant: "default",
  });
  hasRootPermission.mockResolvedValue(true);
  const choose = () =>
    app.request(route + "?publicRead=true", { method: "POST", headers });
  expect(await (await choose()).json()).toEqual([route, route, route, second]);
  expect(hasRootPermission).toHaveBeenLastCalledWith("reader");
  hasRootPermission.mockResolvedValue(false);
  expect((await choose()).status).toBe(403);
  authenticationMe.mockResolvedValue({
    authenticated: false,
    variant: "anonymous",
  });
  hasRootPermission.mockResolvedValue(true);
  expect((await choose()).status).toBe(401);
});

it.each([
  "?publicRead=1",
  "?publicRead=true&publicRead=false",
  "/publish?publicRead=true",
])(
  "rejects ambiguous choices and non-collection writes for %s",
  async (suffix) => {
    const result = await application().request(route + suffix, {
      method: "POST",
    });
    expect(result.status).toBe(400);
  },
);
