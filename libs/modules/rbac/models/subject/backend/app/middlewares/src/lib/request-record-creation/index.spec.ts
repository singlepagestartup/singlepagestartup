/**
 * BDD Suite: Public reads on record creation.
 * Given: concurrent collection writes with different visibility choices.
 * When: an administrator sets publicRead for a new record.
 * Then: only that request and its target collection receive the choice.
 */
import { Hono } from "hono";
import {
  recordCreationRouteFor,
  registerRecordRoute,
  type IRepositoryConfiguration,
} from "@sps/shared-backend-api";
import { RBAC_PRIVILEGED_CONTEXT_KEY } from "@sps/shared-utils";
import { Middleware } from "./index";

const route = "/api/test/articles";
const second = "/api/test/labels";
const automatic = { recordRoute: route } as IRepositoryConfiguration;
const manual = {} as IRepositoryConfiguration;
const sensitive = { sensitive: true } as IRepositoryConfiguration;
const other = { recordRoute: second } as IRepositoryConfiguration;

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
      authenticationMe: jest.fn(),
      isAdmin: jest.fn(),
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

it("rejects a caller without an admin credential before applying the choice", async () => {
  const result = await application(false).request(route + "?publicRead=true", {
    method: "POST",
  });
  expect(result.status).toBe(401);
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
