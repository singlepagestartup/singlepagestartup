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
import type { IFilter } from "../../query-builder/filters";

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
  it("only sends identifiers and order for an opt-in metadata list", async () => {
    const service = createService();
    service.findMetadata = jest
      .fn()
      .mockResolvedValue([{ id: "link", orderIndex: 1, title: "hidden" }]);
    const controller = new Controller(service);
    const app = new Hono();
    app.get("/", findRoute(controller, "/")!.handler);
    const response = await app.request("/");
    expect(response.headers.get("Cache-Control")).toContain("no-store");
    expect(await response.json()).toEqual({
      data: [{ id: "link", orderIndex: 1 }],
    });
    expect(service.find).not.toHaveBeenCalled();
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
