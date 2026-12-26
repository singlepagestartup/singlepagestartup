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
    restore: jest.fn(),
    destroy: jest.fn(),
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

  it("sends a privileged delete to its own route with the caller's credentials", async () => {
    const host = "https://api.example.test";
    const route = "/api/blog/articles";
    const id = "32f2a40f-10c8-4992-b29a-f37743c717ed";
    const api = factory({ host, route });
    const implementation = jest.requireActual("@sps/shared-frontend-api")
      .actions.delete;
    const remove = jest
      .mocked(actions.delete)
      .mockImplementation(implementation);
    const request = jest
      .spyOn(globalThis, "fetch")
      .mockImplementation(async () => Response.json({ data: { id } }));
    try {
      const options = { headers: { Authorization: "Bearer editor" } };
      await api.delete({ id, options });
      await api.delete({ id, options, cascade: false });
      await api.delete({ id, options, cascade: true });
      await expect(
        api.delete({ id, params: { cascade: true } }),
      ).rejects.toThrow("cascade");
      await expect(api.delete({ id: "cascade/" + id })).rejects.toThrow(
        "Invalid record ID",
      );
      expect(
        request.mock.calls.map(([url, init]) => [
          init?.method,
          new URL(String(url)).pathname,
          new Headers(init?.headers).get("Authorization"),
        ]),
      ).toEqual([
        ["DELETE", route + "/" + id, "Bearer editor"],
        ["DELETE", route + "/" + id, "Bearer editor"],
        ["DELETE", route + "/cascade/" + id, "Bearer editor"],
      ]);
    } finally {
      request.mockRestore();
      remove.mockReset();
    }
  });

  it("can request only metadata while retaining the caller's headers", async () => {
    const api = factory({
      route: "/api/blog/articles",
      host: "http://api.test",
    });
    const options = { headers: { Authorization: "Bearer test" } };
    await api.find({ metadataOnly: true, options });
    expect(actions.find).toHaveBeenCalledWith(
      expect.objectContaining({
        metadataOnly: true,
        options,
      }),
    );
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

it("passes the deleted version and the operator credentials through the owning SDK", async () => {
  const options = { headers: { Authorization: "Bearer operator" } };
  const endpoint = { route: "/api/blog/categories", host: "http://api.test" };
  const api = factory({ ...endpoint, options });
  const args = {
    id: "949918c4-a69d-4514-83d6-8a57ba5a6943",
    deletedAt: "2026-01-02T03:04:05.000Z",
  };
  await api.restore(args);
  expect(actions.restore).toHaveBeenCalledWith({
    ...endpoint,
    ...args,
    options,
  });
  await api.destroy({ ...args, confirm: true });
  expect(actions.destroy).toHaveBeenCalledWith({
    ...endpoint,
    ...args,
    confirm: true,
    options,
  });
});
