/**
 * BDD Suite: REST controller read routes.
 *
 * Given: shared REST controllers register generic model routes.
 * When: a controller binds its collection and item routes.
 * Then: static reads precede item lookups, only operators can populate records,
 *       and no dump route is exposed over HTTP.
 */

import { Composer, type Context, type NextFunction } from "grammy";
import { Controller } from ".";
import { Handler as CountHandler } from "./handler/count";
import { type IController } from "../interface";
import { Hono } from "hono";
import {
  PRIVATE_RESPONSE_CONTEXT_KEY,
  RBAC_PRIVILEGED_CONTEXT_KEY,
} from "@sps/shared-utils";
import { ParseQueryMiddleware } from "../../middleware";
import type { IFilter } from "../../query-builder/filters";

const createService = () =>
  ({
    find: jest.fn(),
    populate: jest.fn(),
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

function mountReads(controller: Controller<any>, operator = false) {
  const app = new Hono<{
    Variables: {
      [RBAC_PRIVILEGED_CONTEXT_KEY]?: boolean;
      [PRIVATE_RESPONSE_CONTEXT_KEY]?: boolean;
    };
  }>();
  const observeResponse = jest.fn();
  app.use(async (c, next) => {
    if (operator) {
      c.set(RBAC_PRIVILEGED_CONTEXT_KEY, true);
    }
    await next();
    observeResponse(c.get(PRIVATE_RESPONSE_CONTEXT_KEY));
  });
  app.use(new ParseQueryMiddleware().init());
  for (const route of controller.httpRoutes) {
    if (route.method === "GET") {
      app.get(route.path, route.handler);
    }
  }
  return { app, observeResponse };
}

describe("REST Controller", () => {
  it("passes only find parameters to populate and preserves the filtered graph", async () => {
    const service = createService();
    const rows = [
      { id: "article", placements: [{ id: "link", widget: { id: "text" } }] },
    ];
    service.populate.mockResolvedValue(rows);
    const { app, observeResponse } = mountReads(new Controller(service), true);
    const filters = { and: [{ column: "slug", method: "eq", value: "news" }] };
    const orderBy = { and: [{ column: "createdAt", method: "desc" }] };
    const query = new URLSearchParams({
      "filters[and]": JSON.stringify(filters.and),
      "orderBy[and]": JSON.stringify(orderBy.and),
      limit: "10",
      offset: "2",
      populate: "ignored",
    });

    const response = await app.request(`/populate?${query}`);

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(observeResponse).toHaveBeenCalledWith(true);
    expect(await response.json()).toEqual({ data: rows });
    expect(service.populate).toHaveBeenCalledWith({
      params: { filters, orderBy, limit: "10", offset: "2" },
    });
    expect(service.find).not.toHaveBeenCalled();
    expect(service.findById).not.toHaveBeenCalled();
  });

  it.each(["GET", "HEAD"])(
    "refuses %s /populate without a verified operator even when the request reaches the route",
    async (method) => {
      const service = createService();
      const { app } = mountReads(new Controller(service));

      const response = await app.request("/populate", {
        method,
        headers: {
          Authorization: "Bearer member",
          "X-RBAC-SECRET-KEY": "unverified",
          [RBAC_PRIVILEGED_CONTEXT_KEY]: "true",
        },
      });

      expect(response.status).toBe(403);
      expect(response.headers.get("Cache-Control")).toBe("private, no-store");
      expect(service.populate).not.toHaveBeenCalled();
      expect(service.findById).not.toHaveBeenCalled();
      expect(service.find).not.toHaveBeenCalled();
    },
  );

  it("does not fall back to a flat read when populate is unavailable", async () => {
    const service = createService();
    service.populate = undefined;
    const { app } = mountReads(new Controller(service), true);

    const response = await app.request("/populate");

    expect(response.status).toBe(404);
    expect(service.findById).not.toHaveBeenCalled();
    expect(service.find).not.toHaveBeenCalled();
  });

  it("returns a validation error when traversal exceeds its limit", async () => {
    const service = createService();
    service.populate.mockRejectedValue(
      new Error("Validation error. Populate row limit exceeded"),
    );
    const { app } = mountReads(new Controller(service), true);

    const response = await app.request("/populate");

    expect(response.status).toBe(400);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(service.find).not.toHaveBeenCalled();
  });

  it("keeps populate before item lookups when a controller replaces find", async () => {
    const service = createService();
    service.populate.mockResolvedValue([]);
    const controller = new CustomController(service, [
      { method: "GET", path: "/", handler: (c) => c.text("custom") },
      { method: "GET", path: "/:uuid", handler: (c) => c.text("item") },
    ]);
    const { app } = mountReads(controller, true);

    const collection = await app.request("/");
    const populated = await app.request("/populate");
    const item = await app.request("/record");

    expect(await collection.text()).toBe("custom");
    expect(await populated.json()).toEqual({ data: [] });
    expect(await item.text()).toBe("item");
  });

  it("keeps administrative collections closed and registers inherited populate once", () => {
    const service = createService();
    const restricted = new CustomController(service, [
      { method: "GET", path: "/admin-records", handler: jest.fn() },
    ]);
    const extended = new CustomController(service, [
      ...restricted.httpRoutes,
      ...new Controller(service).httpRoutes,
    ]);

    expect(findRoute(restricted, "/populate")).toBeUndefined();
    expect(
      extended.httpRoutes.filter((r) => r.path === "/populate"),
    ).toHaveLength(1);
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
