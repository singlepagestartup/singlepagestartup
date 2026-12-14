/**
 * BDD Suite: server api factory.
 *
 * Given: suite fixtures and test doubles are prepared for deterministic behavior.
 * When: a scenario action from this suite is executed.
 * Then: assertions verify expected observable behavior and contracts.
 */

jest.mock("@sps/shared-frontend-api", () => ({
  actions: {
    findById: jest.fn(),
    find: jest.fn(),
    count: jest.fn(),
    update: jest.fn(),
    create: jest.fn(),
    delete: jest.fn(),
    findOrCreate: jest.fn(),
    bulkCreate: jest.fn(),
    bulkUpdate: jest.fn(),
  },
}));

import { actions } from "@sps/shared-frontend-api";
import { factory } from "./index";

describe("server api factory", () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it("forwards route/host/default params and options to find", async () => {
    const findMock = actions.find as jest.Mock;
    findMock.mockResolvedValue([{ id: "1" }]);

    const api = factory({
      route: "/api/ecommerce/products",
      host: "http://localhost:3000",
      params: { limit: 10 },
      options: { headers: { "X-Test": "1" } },
    });

    await api.find();

    expect(findMock).toHaveBeenCalledWith({
      route: "/api/ecommerce/products",
      host: "http://localhost:3000",
      params: { limit: 10 },
      options: { headers: { "X-Test": "1" } },
    });
  });

  it("allows method-level params/options override for findById", async () => {
    const findByIdMock = actions.findById as jest.Mock;
    findByIdMock.mockResolvedValue({ id: "entity-id" });

    const api = factory({
      route: "/api/ecommerce/attributes",
      host: "http://localhost:3000",
      params: { limit: 10 },
      options: { headers: { "X-Test": "1" } },
    });

    await api.findById({
      id: "entity-id",
      params: {
        filters: { and: [{ column: "id", method: "eq", value: "x" }] },
      },
      options: { headers: { "X-Request": "abc" } },
    });

    expect(findByIdMock).toHaveBeenCalledWith({
      route: "/api/ecommerce/attributes",
      host: "http://localhost:3000",
      id: "entity-id",
      params: {
        filters: { and: [{ column: "id", method: "eq", value: "x" }] },
      },
      options: { headers: { "X-Request": "abc" } },
    });
  });

  it("reads a typed graph through the configured populate route without caching", async () => {
    const api = factory<{ id: string }>({
      host: "https://api.example.test",
      route: "/api/blog/articles",
      params: { limit: 10 },
    });
    const rows = [
      { id: "article", placements: [{ id: "link", widget: { id: "widget" } }] },
    ];
    (actions.find as jest.Mock).mockResolvedValueOnce(rows);
    const headers = new Headers({
      "X-RBAC-SECRET-KEY": "test-key",
      "cache-control": "public",
      "X-SPS-Query-Tag": "find-tag",
    });
    const params = {
      filters: { and: [{ column: "slug", method: "eq", value: "article" }] },
      orderBy: { and: [{ column: "orderIndex", method: "asc" as const }] },
      limit: 1,
      offset: 2,
    };
    const input = {
      host: "https://unexpected.example.test",
      route: "/unexpected",
      params: { ...params, populate: "unexpected" },
      options: {
        method: "POST",
        body: "unexpected",
        headers,
        cache: "force-cache" as const,
        credentials: "include" as const,
        next: { revalidate: 60, tags: ["find"] },
      },
    };
    const result = await api.populate<{
      placements: { id: string; widget: { id: string } }[];
    }>(input);

    expect(result).toEqual(rows);
    expect(result?.[0].placements[0].widget.id).toBe("widget");
    expect(actions.find).toHaveBeenCalledWith({
      host: "https://api.example.test",
      route: "/api/blog/articles/populate",
      params,
      options: {
        method: "GET",
        body: undefined,
        headers: {
          "x-rbac-secret-key": "test-key",
          "Cache-Control": "no-store",
        },
        credentials: "omit",
        cache: "no-store",
        next: { revalidate: 0, tags: [] },
      },
    });
    expect(headers.get("cache-control")).toBe("public");
  });

  it("keeps relation defaults without adding credentials or changing find", async () => {
    const defaults = {
      host: "https://api.example.test",
      route: "/api/blog/articles-to-widgets",
      params: { limit: 10 },
      options: { next: { revalidate: 60 } },
    };
    const api = factory(defaults);
    await api.populate();
    expect(actions.find).toHaveBeenCalledWith(
      expect.objectContaining({
        route: "/api/blog/articles-to-widgets/populate",
        params: defaults.params,
        options: expect.objectContaining({
          credentials: "omit",
          headers: { "Cache-Control": "no-store" },
        }),
      }),
    );
    await api.find();
    expect(actions.find).toHaveBeenLastCalledWith(defaults);
  });

  it.each([
    "find",
    "findById",
    "count",
    "create",
    "update",
    "delete",
    "findOrCreate",
    "bulkCreate",
    "bulkUpdate",
  ] as const)(
    "keeps %s on the configured host and route for untyped caller props",
    async (operation) => {
      const api = factory({
        host: "https://api.example.test",
        route: "/api/ecommerce/products",
      });
      const input = {
        host: "http://untrusted.example.test",
        route: "/unexpected",
        id: "entity-id",
        data: operation.startsWith("bulk") ? [{}] : {},
        params: { limit: 3 },
        options: { headers: { "X-Request": "allowed" } },
        tag: "request-tag",
        revalidate: 30,
        unexpected: "must not reach the action",
      };
      await api[operation](input as never);
      expect(actions[operation]).toHaveBeenCalledWith(
        expect.objectContaining({
          host: "https://api.example.test",
          route: "/api/ecommerce/products",
          params: input.params,
          options: input.options,
          tag: input.tag,
          revalidate: input.revalidate,
        }),
      );
      const forwarded = (actions[operation] as jest.Mock).mock.calls[0][0];
      expect(forwarded).not.toHaveProperty("unexpected");
      if (["findById", "update", "delete"].includes(operation))
        expect(forwarded.id).toBe(input.id);
      if (
        [
          "create",
          "update",
          "findOrCreate",
          "bulkCreate",
          "bulkUpdate",
        ].includes(operation)
      )
        expect(forwarded.data).toBe(input.data);
    },
  );

  it("retains explicit undefined params/options overrides", async () => {
    const api = factory({
      host: "https://api.example.test",
      route: "/api/ecommerce/products",
      params: { limit: 10 },
      options: { headers: { "X-Default": "1" } },
    });
    await api.find({
      params: undefined,
      options: undefined,
      catchErrors: true,
    });
    expect(actions.find).toHaveBeenCalledWith(
      expect.objectContaining({
        params: undefined,
        options: undefined,
        catchErrors: true,
      }),
    );
  });

  it("routes mutation helpers to corresponding actions", async () => {
    const createMock = actions.create as jest.Mock;
    const updateMock = actions.update as jest.Mock;
    const deleteMock = actions.delete as jest.Mock;
    const findOrCreateMock = actions.findOrCreate as jest.Mock;
    const bulkCreateMock = actions.bulkCreate as jest.Mock;
    const bulkUpdateMock = actions.bulkUpdate as jest.Mock;

    const api = factory({
      route: "/api/ecommerce/products-to-attributes",
      host: "http://localhost:3000",
    });

    await api.create({ data: { productId: "p1" } });
    await api.update({ id: "rel-1", data: { attributeId: "a1" } });
    await api.delete({ id: "rel-1" });
    await api.findOrCreate({ data: { productId: "p1", attributeId: "a1" } });
    await api.bulkCreate({ data: [{ productId: "p1", attributeId: "a1" }] });
    await api.bulkUpdate({ data: [{ productId: "p1", attributeId: "a1" }] });

    expect(createMock).toHaveBeenCalledTimes(1);
    expect(updateMock).toHaveBeenCalledTimes(1);
    expect(deleteMock).toHaveBeenCalledTimes(1);
    expect(findOrCreateMock).toHaveBeenCalledTimes(1);
    expect(bulkCreateMock).toHaveBeenCalledTimes(1);
    expect(bulkUpdateMock).toHaveBeenCalledTimes(1);
  });
});
