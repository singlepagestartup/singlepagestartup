import { Hono } from "hono";
import { Handler } from "./index";
import type { Service } from "../../../service";

function fixture() {
  const resolve = jest.fn();
  const query = jest.fn();
  const handler = new Handler({
    content: { resolve },
    search: { query },
  } as unknown as Service);
  const app = new Hono();
  app.get("/api/host/pages/content", (c) => handler.execute(c));
  return { app, resolve, query };
}

it("offers the same anonymous, no-store route for verified search results", async () => {
  const { app, resolve, query } = fixture();
  const data = { partial: true, hits: [] };
  query.mockResolvedValue(data);
  const response = await app.request("/api/host/pages/content?q=design");
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ data });
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(response.headers.get("X-Robots-Tag")).toBe("noindex");
  expect(query).toHaveBeenCalledWith("design", expect.any(AbortSignal));
  expect(resolve).not.toHaveBeenCalled();
});

it("rejects a request that mixes a pathname with a query", async () => {
  const { app, resolve, query } = fixture();
  const response = await app.request(
    "/api/host/pages/content?url=%2Fru&q=design",
  );
  expect(response.status).toBe(400);
  expect(resolve).not.toHaveBeenCalled();
  expect(query).not.toHaveBeenCalled();
});

it("passes only the pathname to the guest operation and prevents caching", async () => {
  const { app, resolve } = fixture();
  const data = {
    language: "en",
    blocks: [{ type: "heading", text: "An article", level: 1 }],
  };
  resolve.mockResolvedValue(data);
  const response = await app.request(
    "/api/host/pages/content?url=%2Fen%2Farticle&preview=true",
    {
      headers: {
        Cookie: "rbac.subject.jwt=example",
        Authorization: "Bearer example",
        "X-RBAC-SECRET-KEY": "example",
      },
    },
  );

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ data });
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(response.headers.get("X-Robots-Tag")).toBe("noindex");
  expect(resolve).toHaveBeenCalledWith("/en/article");
});

it.each([
  "https://elsewhere.test/ru",
  "//elsewhere.test/ru",
  "/en?preview=1",
  "/en\\hidden",
  "/en#anchor",
])("rejects non-pathname input %s without calling the service", async (url) => {
  const { app, resolve } = fixture();
  const response = await app.request(
    `/api/host/pages/content?${new URLSearchParams({ url })}`,
  );
  expect(response.status).toBe(400);
  expect(resolve).not.toHaveBeenCalled();
});

it("returns a 404 for content the service refuses to publish", async () => {
  const { app, resolve } = fixture();
  resolve.mockRejectedValue(
    new Error("Not Found error. Page content not found"),
  );
  const response = await app.request(
    "/api/host/pages/content?url=%2Fru%2Fprivate",
  );
  expect(response.status).toBe(404);
  expect(response.headers.get("Cache-Control")).toBe("no-store");
});

it.each([
  "/en/admin",
  "/en/%61dmin",
  "/ru/.well-known/test",
  "/ru/images/logo.svg",
])(
  "does not allow a reserved URL %s to be read as document content",
  async (url) => {
    const { app, resolve } = fixture();
    const response = await app.request(
      `/api/host/pages/content?${new URLSearchParams({ url })}`,
    );
    expect(response.status).toBe(404);
    expect(resolve).not.toHaveBeenCalled();
  },
);
