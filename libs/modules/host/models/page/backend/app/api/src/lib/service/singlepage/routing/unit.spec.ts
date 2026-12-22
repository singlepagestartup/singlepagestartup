import { api as rbacModuleRoleApi } from "@sps/rbac/models/role/sdk/server";
jest.mock("@sps/rbac/models/role/sdk/server", () => ({
  api: { publicResourceIds: jest.fn() },
}));
import { Service as RoutingService, type IRouteRecord } from "./index";
const sources = [
  {
    name: "social.profiles",
    route: "/api/social/profiles",
    resource: { table: "profiles", columns: ["id"], references: [] },
  },
  {
    name: "custom.owners",
    route: "/api/custom/owners",
    resource: { table: "owners", columns: ["id"], references: [] },
  },
  {
    name: "custom.items",
    route: "/api/custom/items",
    resource: { table: "items", columns: ["id"], references: [] },
  },
  {
    name: "custom.links",
    route: "/api/custom/links",
    resource: {
      table: "links",
      columns: ["id", "customOwner", "customTarget"],
      references: [
        { column: "customOwner", table: "owners", targetColumn: "id" },
        { column: "customTarget", table: "items", targetColumn: "id" },
      ],
    },
  },
];
it("reads relation keys from the service resource descriptions in both directions", () => {
  const routing = new RoutingService(sources);
  expect(routing.relation("custom.links", "custom.owners")).toEqual({
    source: "custom.owners",
    sourceKey: "customOwner",
    target: "custom.items",
    targetKey: "customTarget",
  });
  expect(routing.relation("custom.links", "custom.items")).toEqual({
    source: "custom.items",
    sourceKey: "customTarget",
    target: "custom.owners",
    targetKey: "customOwner",
  });
});
it("does not permit arbitrary unregistered endpoint reads", async () => {
  await expect(
    new RoutingService(sources).find("other.private"),
  ).rejects.toThrow("Unknown route source");
});
function itemId(index: number) {
  return `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`;
}

it("uses the Startup find override for both enumeration and search", async () => {
  const record = { id: itemId(1), slug: "startup" };
  class StartupRouting extends RoutingService {
    override async find() {
      return [record];
    }
  }
  const routing = new StartupRouting(sources);
  const request = jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async () =>
      Response.json({ data: [{ id: itemId(1), slug: "base" }] }),
    );
  try {
    const rows = await routing.all("custom.items");
    const steps: { id: string; record?: IRouteRecord }[] = [];
    for await (const step of routing.searchRecords({
      name: "custom.items",
      signal: new AbortController().signal,
      exactIds: new Map(),
    })) {
      steps.push(step);
    }
    expect(rows).toEqual([record]);
    expect(steps).toEqual([{ id: record.id, record }]);
    expect(request).not.toHaveBeenCalled();
  } finally {
    request.mockRestore();
  }
});

it("keeps the original offset across denied relations and reads each visible target once", async () => {
  const request = jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (input) => {
      const url = new URL(String(input));
      if (url.pathname === "/api/custom/links") {
        const offset = Number(url.searchParams.get("offset"));
        const data = Array.from({ length: offset ? 1 : 100 }, (_, index) => ({
          id: itemId(offset + index),
        }));
        return Response.json({ metadataOnly: true, data });
      }
      const id = url.pathname.split("/").at(-1);
      if (id === itemId(99)) {
        return Response.json({ message: "private" }, { status: 403 });
      }
      return Response.json({ data: { id, customTarget: "target-" + id } });
    });
  try {
    const rows = await new RoutingService(sources).enumerate(
      "custom.links",
      "id",
    );
    expect(rows).toHaveLength(100);
    expect(rows.at(-1)).toEqual({
      id: itemId(100),
      customTarget: "target-" + itemId(100),
    });
    expect(rows.some(({ id }) => id === itemId(99))).toBe(false);
    expect(request).toHaveBeenCalledTimes(103);
  } finally {
    request.mockRestore();
  }
});

it("resumes search past an entire denied batch without exposing its metadata", async () => {
  const publicId = itemId(33);
  const request = jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (input) => {
      const url = new URL(String(input));
      if (url.pathname === "/api/custom/items") {
        const last = url.searchParams.get("filters[and][0][value]");
        const data =
          last === itemId(32)
            ? [{ id: publicId }]
            : Array.from({ length: 32 }, (_, i) => ({ id: itemId(i + 1) }));
        return Response.json({ metadataOnly: true, data });
      }
      if (url.pathname.endsWith("/" + publicId)) {
        return Response.json({ data: { id: publicId, slug: "visible" } });
      }
      return Response.json({ message: "private" }, { status: 403 });
    });
  try {
    const steps: { id: string; record?: IRouteRecord }[] = [];
    for await (const step of new RoutingService(sources).searchRecords({
      name: "custom.items",
      signal: new AbortController().signal,
      exactIds: new Map(),
    })) {
      steps.push(step);
    }
    expect(steps).toHaveLength(33);
    expect(steps[31]).toEqual({ id: itemId(32), record: undefined });
    expect(steps[32]).toEqual({
      id: publicId,
      record: { id: publicId, slug: "visible" },
    });
  } finally {
    request.mockRestore();
  }
});

it("uses complete collection rows without requesting missing detail routes", async () => {
  const rows = [{ id: itemId(1), slug: "visible", title: "Full response" }];
  const request = jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(Response.json({ data: rows }));
  try {
    await expect(
      new RoutingService(sources).resolve("custom.items", "slug", "visible"),
    ).resolves.toEqual(rows);
    expect(request).toHaveBeenCalledTimes(1);
  } finally {
    request.mockRestore();
  }
});

it("reads a permitted exact ID through the SDK without requesting its collection", async () => {
  const request = jest.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(JSON.stringify({ data: { id: "one" } }), {
      headers: { "Content-Type": "application/json" },
    }),
  );
  try {
    expect(
      await new RoutingService(sources).findById("custom.items", "one"),
    ).toEqual({ id: "one" });
    expect(String(request.mock.calls[0][0])).toMatch(
      /\/api\/custom\/items\/one\?/,
    );
    expect(request.mock.calls[0][1]?.headers).not.toHaveProperty(
      "Authorization",
    );
  } finally {
    request.mockRestore();
  }
});
it("preserves denied exact reads and treats a missing ID as absent", async () => {
  const request = jest.spyOn(globalThis, "fetch");
  try {
    const routing = new RoutingService(sources);
    request.mockResolvedValue(
      new Response(JSON.stringify({ message: "denied" }), { status: 403 }),
    );
    await expect(
      routing.findById("custom.items", "private"),
    ).rejects.toMatchObject({ status: 403 });
    request.mockResolvedValue(
      new Response(JSON.stringify({ message: "missing" }), { status: 404 }),
    );
    await expect(
      routing.findById("custom.items", "missing"),
    ).resolves.toBeUndefined();
  } finally {
    request.mockRestore();
  }
});

it("reads valid author IDs only from the public Author endpoint", async () => {
  const routing = new RoutingService(sources);
  const id = "61ed455d-8cce-458f-9992-a12e1fcb449a";
  const request = jest.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(JSON.stringify({ data: null }), {
      headers: { "Content-Type": "application/json" },
    }),
  );
  try {
    await expect(routing.publicAuthor("private-slug")).resolves.toBeNull();
    await expect(routing.publicAuthor(id.toUpperCase())).resolves.toBeNull();
    expect(request).toHaveBeenCalledTimes(1);
    expect(new URL(String(request.mock.calls[0][0])).pathname).toBe(
      `/api/social/profiles/authors/${id}`,
    );
    expect(request.mock.calls[0][1]?.credentials).toBe("omit");
  } finally {
    request.mockRestore();
  }
});

it("enumerates exact public records when their collection is protected", async () => {
  const routing = new RoutingService(sources);
  jest.spyOn(routing, "all").mockRejectedValue({ status: 403 });
  jest
    .mocked(rbacModuleRoleApi.publicResourceIds)
    .mockResolvedValue(["public", "denied", "missing"]);
  const read = jest
    .spyOn(routing, "findById")
    .mockImplementation(async (_name, id) => {
      if (id === "denied") throw { status: 403 };
      if (id === "missing") return undefined;
      return { id, slug: "visible" };
    });
  expect(await routing.enumerate("custom.items", "slug")).toEqual([
    { id: "public", slug: "visible" },
  ]);
  expect(rbacModuleRoleApi.publicResourceIds).toHaveBeenCalledWith({
    params: { resource: "/api/custom/items" },
    options: expect.objectContaining({ redirect: "error" }),
  });
  expect(read).toHaveBeenCalledTimes(3);
});
it("uses the same exact public records to resolve non-ID URL fields", async () => {
  const routing = new RoutingService(sources);
  jest.spyOn(routing, "find").mockRejectedValue({ status: 403 });
  jest
    .mocked(rbacModuleRoleApi.publicResourceIds)
    .mockResolvedValue(["public"]);
  jest
    .spyOn(routing, "findById")
    .mockResolvedValue({ id: "public", slug: "visible" });
  expect(await routing.resolve("custom.items", "slug", "visible")).toEqual([
    { id: "public", slug: "visible" },
  ]);
  expect(await routing.resolve("custom.items", "slug", "other")).toEqual([]);
});
it("requests only matching public slug IDs from the mounted source with no discovery fallback", async () => {
  jest.mocked(rbacModuleRoleApi.publicResourceIds).mockClear();
  const publicSlugIds = jest.fn().mockResolvedValue(["public"]);
  const routing = new RoutingService(
    sources.map((source) =>
      source.name === "custom.items" ? { ...source, publicSlugIds } : source,
    ),
  );
  const read = jest.spyOn(routing, "findById");
  expect(await routing.publicContentIds("custom.items", "visible", 2)).toEqual([
    "public",
  ]);
  expect(publicSlugIds).toHaveBeenCalledWith("visible", 2);
  await expect(
    routing.publicContentIds("unknown.items", "visible", 2),
  ).rejects.toThrow("Public slug route is unavailable");
  await expect(
    new RoutingService(sources).publicContentIds("custom.items", "visible", 2),
  ).rejects.toThrow("Public slug route is unavailable");
  expect(rbacModuleRoleApi.publicResourceIds).not.toHaveBeenCalled();
  expect(read).not.toHaveBeenCalled();
});
it("resolves protected slugs for HTML and SEO through matching IDs and guest detail checks", async () => {
  jest.mocked(rbacModuleRoleApi.publicResourceIds).mockClear();
  const publicSlugIds = jest.fn().mockResolvedValue(["public", "denied"]);
  const routing = new RoutingService(
    sources.map((source) =>
      source.name === "custom.items" ? { ...source, publicSlugIds } : source,
    ),
  );
  jest.spyOn(routing, "find").mockRejectedValue({ status: 403 });
  const read = jest
    .spyOn(routing, "findById")
    .mockImplementation(async (_name, id) => {
      if (id === "denied") {
        throw { status: 403 };
      }
      return { id, slug: "visible" };
    });
  expect(await routing.resolve("custom.items", "slug", "visible")).toEqual([
    { id: "public", slug: "visible" },
  ]);
  expect(publicSlugIds).toHaveBeenCalledWith("visible", 2);
  expect(read).toHaveBeenCalledTimes(2);
  publicSlugIds.mockResolvedValueOnce(["one", "two", "three"]);
  await expect(
    routing.resolve("custom.items", "slug", "ambiguous"),
  ).rejects.toThrow("route candidate limit");
  expect(read).toHaveBeenCalledTimes(2);
  expect(rbacModuleRoleApi.publicResourceIds).not.toHaveBeenCalled();
});
it("omits missing and denied detail URLs and propagates outages", async () => {
  const request = jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (input) => {
      const path = new URL(String(input)).pathname;
      if (path.endsWith("/items")) {
        return Response.json({
          metadataOnly: true,
          data: [1, 2, 3].map((n) => ({ id: itemId(n) })),
        });
      }
      if (path.endsWith(itemId(1))) {
        return Response.json({ data: { id: itemId(1), slug: "visible" } });
      }
      return Response.json(
        { message: "unavailable" },
        { status: path.endsWith(itemId(2)) ? 403 : 404 },
      );
    });
  try {
    const routing = new RoutingService(sources);
    await expect(routing.enumerate("custom.items", "slug")).resolves.toEqual([
      { id: itemId(1), slug: "visible" },
    ]);
    request.mockResolvedValueOnce(
      Response.json({ message: "outage" }, { status: 503 }),
    );
    await expect(routing.enumerate("custom.items")).rejects.toMatchObject({
      status: 503,
    });
  } finally {
    request.mockRestore();
  }
});
