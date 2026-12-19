import { Hono } from "hono";
import {
  createAppAssembly,
  mountApiModules,
  type IContentModule,
  type IExceptionFilter,
} from "@sps/shared-backend-api";
import { factory } from "@sps/shared-frontend-server-api";
import {
  createService as createPage,
  bootstrap as bootstrapPage,
} from "@sps/host/models/page/backend/app/api/src/lib/bootstrap";
import { App } from "./app";

it("resolves Page masks before HTTP startup with the assembly's route sources", async () => {
  const assembly = createAppAssembly();
  const otherAssembly = createAppAssembly();
  const page = createPage(assembly);
  const otherPage = createPage(otherAssembly);
  const filter: IExceptionFilter = {
    catch: async (error, context) =>
      context.json({ message: error.message }, 500),
  };
  const host = new App(filter, assembly);
  const resource = {
    table: "tenant.custom_content",
    columns: ["id", "slug"],
    references: [],
  };
  const describeRoutes = jest.fn(() => [
    { route: "/custom-content", resource },
  ]);
  const publicSlugIds = jest.fn().mockResolvedValue(["candidate-id"]);
  host.configureRouting({ project: { describeRoutes, publicSlugIds } });
  jest.spyOn(page, "find").mockResolvedValue([
    {
      id: "page",
      url: "/content/[project.custom-content.slug]",
      variant: "default",
    },
  ] as Awaited<ReturnType<typeof page.find>>);
  const fetch = jest.spyOn(globalThis, "fetch").mockImplementation(
    async (input) =>
      new Response(JSON.stringify({ data: [{ id: "content" }] }), {
        status: String(input).includes("/api/project/custom-content?")
          ? 200
          : 404,
        headers: { "content-type": "application/json" },
      }),
  );
  try {
    expect(describeRoutes).not.toHaveBeenCalled();
    await expect(
      otherPage.routing.find("project.custom-content"),
    ).rejects.toThrow("Unknown route source");
    const url = "/content/example";
    await expect(page.findByUrl({ url })).resolves.toMatchObject({
      routeParams: { "project.custom-content.slug": "example" },
    });
    await expect(
      page.routing.publicContentIds("project.custom-content", "example", 2),
    ).resolves.toEqual(["candidate-id"]);
    expect(publicSlugIds).toHaveBeenCalledWith("/custom-content", "example", 2);
    await expect(
      otherPage.routing.publicContentIds(
        "project.custom-content",
        "example",
        2,
      ),
    ).rejects.toThrow("Public slug route is unavailable");
    expect(describeRoutes).toHaveBeenCalledTimes(1);

    const { app } = await bootstrapPage(assembly);
    expect(app.controller.service).toBe(page);
    const response = await app.hono.request(
      "/find-by-url?url=" + encodeURIComponent(url),
    );
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      data: { routeParams: { "project.custom-content.slug": "example" } },
    });
    expect(describeRoutes).toHaveBeenCalledTimes(1);
  } finally {
    fetch.mockRestore();
  }
});

it("derives each Host's Page sources from the modules mounted on its HTTP app", async () => {
  const tenantAssembly = createAppAssembly();
  const catalogAssembly = createAppAssembly();
  const filter: IExceptionFilter = {
    catch: async (error, context) =>
      context.json({ message: error.message }, 500),
  };
  const tenantHost = new App(filter, tenantAssembly);
  const catalogHost = new App(filter, catalogAssembly);
  await Promise.all([tenantHost.init(), catalogHost.init()]);

  const tenantApi = new Hono();
  const catalogApi = new Hono();
  const content = new Hono();
  content.get("/items", (c) => c.json({ data: [{ id: "tenant-item" }] }));
  mountApiModules(tenantApi, {
    host: tenantHost,
    tenant: {
      hono: content,
      describeRoutes: () => [
        {
          route: "/items",
          resource: { table: "custom.items", columns: ["id"], references: [] },
        },
      ],
    },
  });
  mountApiModules(catalogApi, { host: catalogHost });

  const fetch = jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (input) =>
      tenantApi.request(new URL(String(input)).pathname),
    );
  try {
    await expect(
      createPage(tenantAssembly).routing.find("tenant.items"),
    ).resolves.toEqual([{ id: "tenant-item" }]);
    await expect(
      createPage(catalogAssembly).routing.find("tenant.items"),
    ).rejects.toThrow("Unknown route source");
    expect((await catalogApi.request("/api/tenant/items")).status).toBe(404);
  } finally {
    fetch.mockRestore();
  }
});

it("publishes content from the API mount only while the higher module is mounted", async () => {
  const pageId = "10000000-0000-4000-8000-000000000001";
  const widgetId = "10000000-0000-4000-8000-000000000002";
  const externalWidgetId = "10000000-0000-4000-8000-000000000003";
  const payload = (id: string, fields: Record<string, unknown> = {}) => ({
    id,
    variant: "default",
    ...fields,
  });
  const filter: IExceptionFilter = {
    catch: async (error, context) =>
      context.json({ message: error.message }, 500),
  };
  const agent = {
    hono: new Hono(),
    describeRoutes: () => [],
  };
  agent.hono.get("/widgets", (context) =>
    context.json({
      data: [payload(externalWidgetId, { title: "Public Agent notice" })],
    }),
  );
  const registries = {
    agent: {
      models: {
        widget: {
          api: factory({
            host: "http://localhost",
            route: "/api/agent/widgets",
          }),
          routeSource: "agent.widgets",
          variants: { default: { fields: { title: 2 } } },
        },
      },
      relations: {},
    },
  } satisfies Record<string, IContentModule>;

  function mount(includeAgent: boolean) {
    const assembly = createAppAssembly();
    const host = new App(filter, assembly);
    host.hono.get("/pages-to-layouts", (context) => context.json({ data: [] }));
    host.hono.get("/pages-to-widgets", (context) =>
      context.json({
        data: [payload(pageId, { pageId, widgetId, orderIndex: 0 })],
      }),
    );
    host.hono.get("/widgets", (context) =>
      context.json({ data: [payload(widgetId)] }),
    );
    host.hono.get("/widgets-to-external-widgets", (context) =>
      context.json({
        data: [
          payload(widgetId, {
            widgetId,
            externalWidgetId,
            externalModule: "agent",
            orderIndex: 0,
          }),
        ],
      }),
    );
    const api = new Hono();
    mountApiModules(api, includeAgent ? { host, agent } : { host }, registries);
    const page = createPage(assembly);
    jest
      .spyOn(page, "find")
      .mockResolvedValue([payload(pageId, { url: "/" })] as Awaited<
        ReturnType<typeof page.find>
      >);
    return { api, page };
  }

  const installed = mount(true);
  const unmounted = mount(false);
  let api = installed.api;
  const fetch = jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (input, options) => {
      const headers = new Headers(options?.headers);
      expect(headers.get("Authorization")).toBeNull();
      expect(headers.get("Cookie")).toBeNull();
      expect(headers.get("X-RBAC-SECRET-KEY")).toBeNull();
      expect(options?.credentials).toBe("omit");
      const url = new URL(String(input));
      return api.request(url.pathname + url.search);
    });
  try {
    expect(installed.page.content.searchSource("agent.widgets")).toBeDefined();
    await expect(installed.page.content.resolve("/en")).resolves.toEqual({
      language: "en",
      blocks: [{ type: "heading", level: 2, text: "Public Agent notice" }],
    });

    api = unmounted.api;
    fetch.mockClear();
    expect(
      unmounted.page.content.searchSource("agent.widgets"),
    ).toBeUndefined();
    await expect(unmounted.page.content.resolve("/en")).rejects.toThrow(
      "Not Found",
    );
    expect(
      fetch.mock.calls.some(([input]) => String(input).includes("/agent/")),
    ).toBe(false);
  } finally {
    fetch.mockRestore();
  }
});
