/**
 * BDD Suite: REST controller count route.
 *
 * Given: shared REST controllers register generic model routes.
 * When: default routes are bound or the count handler executes.
 * Then: GET /count is registered before parameterized item routes and returns
 *       numeric data, and no dump route is exposed over HTTP at all.
 */

import { Composer, type Context, type NextFunction } from "grammy";
import { Controller } from ".";
import { Handler as CountHandler } from "./handler/count";
import { type IController } from "../interface";
import { Hono } from "hono";
import { z } from "zod";
import type { IFilter } from "../../query-builder/filters";
import {
  configureRecordAccess,
  isRecordCollection,
  isRecordRoute,
  registerRecordRoute,
  registerAdministrativeRoute,
  recordReadRequired,
} from "../../repository/database/record-access";

const createService = () =>
  ({
    find: jest.fn(),
    count: jest.fn(),
    findById: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    dump: jest.fn(),
    seed: jest.fn(),
    findOrCreate: jest.fn(),
  }) as any;

class CustomController extends Controller<any> {
  constructor(service: any, routes: IController<any>["httpRoutes"]) {
    super(service);
    this.bindHttpRoutes(routes);
  }
}

const findRoute = (controller: Controller<any>, path: string) => {
  return controller.httpRoutes.find((route) => {
    return route.method === "GET" && route.path === path;
  });
};

describe("REST Controller", () => {
  it.each(["model", "relation"])(
    "returns only technical fields in a managed %s list and scopes count",
    async (type) => {
      const recordRoute = "/api/blog/records";
      registerRecordRoute(recordRoute);
      const visibility = jest.fn().mockResolvedValue(() => undefined);
      configureRecordAccess({
        visibility,
        create: jest.fn(),
        remove: jest.fn(),
      });
      const service = createService();
      service.repository = {
        configuration: { repository: { recordRoute, seed: { type } } },
      };
      const fields = {
        id: "link",
        createdAt: "first",
        updatedAt: "last",
        slug: "item",
      };
      service.find.mockResolvedValue([
        {
          ...fields,
          orderIndex: 1,
          title: "hidden",
          leftId: "left",
          rightId: "right",
          variant: "private",
        },
      ]);
      service.count.mockResolvedValue(1);
      service.findById.mockResolvedValue({ ...fields, title: "detail" });
      const controller = new Controller(service);
      const app = new Hono();
      app.get("/", findRoute(controller, "/")!.handler);
      app.get("/count", findRoute(controller, "/count")!.handler);
      app.get("/:uuid", findRoute(controller, "/:uuid")!.handler);
      const response = await app.request("/");
      expect(response.headers.get("Cache-Control")).toContain("no-store");
      expect(await response.json()).toEqual({
        metadataOnly: true,
        data: [type === "relation" ? { ...fields, orderIndex: 1 } : fields],
      });
      const count = await app.request("/count");
      expect(count.headers.get("Cache-Control")).toContain("no-store");
      expect(await count.json()).toEqual({ data: 1 });
      const detail = await app.request("/link");
      expect(detail.headers.get("Cache-Control")).toBe("private, no-store");
      expect(await detail.json()).toEqual({
        data: { ...fields, title: "detail" },
      });
      expect(
        visibility.mock.calls.map(([context]) => context.req.path),
      ).toEqual(["/", "/count"]);
    },
  );

  it("limits registered administrative lists to technical metadata and requires a record visibility scope", async () => {
    const route = "/api/billing/transactions-to-currencies";
    const service = createService();
    const config = { seed: { type: "relation" } };
    service.repository = { configuration: { repository: config } };
    registerRecordRoute(route, config as never);
    registerAdministrativeRoute(route, "GET");
    const visibility = jest.fn().mockResolvedValue(() => undefined);
    configureRecordAccess({ visibility, create: jest.fn(), remove: jest.fn() });
    const row = { id: "link", currencyId: "currency", secret: "hidden" };
    service.find.mockImplementation(async () => {
      expect(recordReadRequired()).toBe(true);
      return [row];
    });
    const controller = new Controller(service);
    const app = new Hono();
    app.get(route, controller.find.bind(controller));
    const response = await app.request(route);
    expect(response.headers.get("Cache-Control")).toContain("no-store");
    expect(await response.json()).toEqual({
      metadataOnly: true,
      data: [{ id: row.id }],
    });
    expect(visibility).toHaveBeenCalled();
    expect(isRecordCollection(route + "/admin-records")).toBe(false);
    expect(isRecordCollection(route)).toBe(true);
    const id = "bb9f7fe5-e34e-42a4-983b-ccc8ebcae307";
    expect(isRecordRoute(route + "/" + id)).toBe(true);
  });

  it("refuses an unregistered collection before reading any data", async () => {
    const service = createService();
    service.repository = {
      configuration: { repository: { recordRoute: "/api/blog/missing" } },
    };
    const controller = new Controller(service);
    const app = new Hono();
    app.get("/", findRoute(controller, "/")!.handler);
    app.get("/count", findRoute(controller, "/count")!.handler);
    expect((await app.request("/")).ok).toBe(false);
    expect((await app.request("/count")).ok).toBe(false);
    expect(service.find).not.toHaveBeenCalled();
    expect(service.count).not.toHaveBeenCalled();
  });

  it("fails closed when a registered route loses its repository policy", async () => {
    registerRecordRoute("/api/blog/articles");
    const service = createService();
    const controller = new Controller(service);
    const app = new Hono();
    app.get("/api/blog/articles", findRoute(controller, "/")!.handler);
    app.get(
      "/api/blog/articles/count",
      findRoute(controller, "/count")!.handler,
    );
    expect((await app.request("/api/blog/articles")).ok).toBe(false);
    expect((await app.request("/api/blog/articles/count")).ok).toBe(false);
    expect(service.find).not.toHaveBeenCalled();
    expect(service.count).not.toHaveBeenCalled();
  });

  it("applies operator-only exclusions before finding, counting or loading a registry record", async () => {
    class PrivateRecordController extends Controller<Record<string, unknown>> {
      protected override nonOperatorReadFilters: IFilter[] = [
        { column: "variant", method: "ne", value: "private" },
      ];
    }

    const service = createService();
    service.find.mockResolvedValue([]);
    service.count.mockResolvedValue(0);
    const controller = new PrivateRecordController(service);
    const query = {
      limit: 2,
      filters: { or: [{ column: "id", method: "eq", value: "record" }] },
    };
    const app = new Hono<{ Variables: { parsedQuery: typeof query } }>();
    app.use(async (c, next) => {
      c.set("parsedQuery", query);
      await next();
    });
    for (const route of controller.httpRoutes.filter(
      ({ method }) => method === "GET",
    )) {
      app.get(route.path, route.handler);
    }

    const filter = { column: "variant", method: "ne", value: "private" };
    for (const path of ["/", "/count", "/record"]) {
      await app.request(path);
    }
    expect(service.find).toHaveBeenNthCalledWith(1, {
      params: {
        limit: 2,
        filters: {
          and: [filter],
          or: [{ column: "id", method: "eq", value: "record" }],
        },
      },
    });
    expect(service.count).toHaveBeenCalledWith({
      params: expect.objectContaining({
        filters: expect.objectContaining({ and: [filter] }),
      }),
    });
    expect(service.find).toHaveBeenNthCalledWith(2, {
      params: {
        limit: 1,
        filters: {
          and: [{ column: "id", method: "eq", value: "record" }, filter],
        },
      },
    });
    expect(service.findById).not.toHaveBeenCalled();
  });
  /**
   * BDD Scenario: default count route ordering.
   *
   * Given: the default shared REST controller.
   * When: its HTTP routes are inspected.
   * Then: GET /count appears before GET /:uuid so the static route wins.
   */
  it("registers GET /count before GET /:uuid by default", () => {
    const controller = new Controller(createService());
    const countIndex = controller.httpRoutes.findIndex((route) => {
      return route.method === "GET" && route.path === "/count";
    });
    const uuidIndex = controller.httpRoutes.findIndex((route) => {
      return route.method === "GET" && route.path === "/:uuid";
    });

    expect(countIndex).toBeGreaterThan(-1);
    expect(uuidIndex).toBeGreaterThan(-1);
    expect(countIndex).toBeLessThan(uuidIndex);
  });

  /**
   * BDD Scenario: count handler response.
   *
   * Given: parsed query params and a service count method.
   * When: the count handler executes.
   * Then: it forwards parsed params and responds with a numeric data payload.
   */
  it("returns count service result as numeric data payload", async () => {
    const service = createService();
    service.count.mockResolvedValue(9);
    const handler = new CountHandler(service);
    const json = jest.fn((payload) => {
      return new Response(JSON.stringify(payload));
    });
    const context = {
      var: {
        parsedQuery: {
          filters: {
            and: [
              {
                column: "status",
                method: "eq",
                value: "active",
              },
            ],
          },
        },
      },
      json,
    } as any;

    await handler.execute(context, jest.fn() as any);

    expect(service.count).toHaveBeenCalledWith({
      params: context.var.parsedQuery,
    });
    expect(json).toHaveBeenCalledWith({
      data: 9,
    });
  });

  /**
   * BDD Scenario: the dump action is not reachable over HTTP.
   *
   * Given: the default shared REST controller.
   * When: its HTTP routes are inspected.
   * Then: no dump route is registered, because dumping runs in process from
   *       the db:dump target and was never called over HTTP.
   */
  it("exposes no dump route over HTTP", () => {
    const controller = new Controller(createService());

    expect(findRoute(controller, "/dump")).toBeUndefined();
    expect(
      controller.httpRoutes.some((route) => route.path.includes("dump")),
    ).toBe(false);
  });

  /**
   * BDD Scenario: a controller binding its own list gets no dump route.
   *
   * Given: a controller binding an explicit route list with no dump entry.
   * When: its HTTP routes are inspected.
   * Then: the read routes are registered and no dump route appears.
   */
  it("registers no dump route for a controller binding its own list", () => {
    const controller = new CustomController(createService(), [
      { method: "GET", path: "/", handler: jest.fn() },
      { method: "GET", path: "/count", handler: jest.fn() },
    ]);

    expect(findRoute(controller, "/")).toBeDefined();
    expect(findRoute(controller, "/count")).toBeDefined();
    expect(findRoute(controller, "/dump")).toBeUndefined();
  });

  /**
   * BDD Scenario: a route keeps the middlewares it declares.
   *
   * Given: a controller binding a route that carries its own middleware.
   * When: its HTTP routes are inspected.
   * Then: the middleware list is exactly what the route declared, because
   *       binding no longer rewrites it.
   */
  it("preserves a route's own middlewares", () => {
    const own = jest.fn();
    const controller = new CustomController(createService(), [
      { method: "GET", path: "/", handler: jest.fn(), middlewares: [own] },
    ]);

    expect(findRoute(controller, "/")?.middlewares).toEqual([own]);
  });

  it("binds Telegram functions to the controller and preserves middleware objects", async () => {
    class TelegramController extends Controller<Record<string, unknown>> {
      constructor(
        routes: IController<Record<string, unknown>>["telegramRoutes"],
      ) {
        super(createService());
        this.bindTelegramRoutes(routes);
      }
    }

    const functionHandler = jest.fn((_context: Context, next: NextFunction) =>
      next(),
    );
    const nestedHandler = jest.fn();
    const middlewareObject = { middleware: jest.fn(() => nestedHandler) };
    const controller = new TelegramController([
      { path: "/command", handler: functionHandler },
      { path: "/reply", handler: middlewareObject },
    ]);
    const composer = new Composer(
      ...controller.telegramRoutes.map(({ handler }) => handler),
    );
    const context = {} as Context;

    await composer.middleware()(context, jest.fn());

    expect(functionHandler.mock.contexts[0]).toBe(controller);
    expect(controller.telegramRoutes[1].handler).toBe(middlewareObject);
    expect(middlewareObject.middleware.mock.contexts[0]).toBe(middlewareObject);
    expect(nestedHandler).toHaveBeenCalledWith(context, expect.anything());
  });
});
