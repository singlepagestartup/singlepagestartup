import { NextRequest } from "next/server";
import { api as hostModulePageApi } from "@sps/host/models/page/sdk/server";
import { proxy } from "../../../proxy";

jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  NEXT_PUBLIC_HOST_SERVICE_URL: "https://project.example",
}));
jest.mock("@sps/host/models/page/sdk/server", () => ({
  api: { search: jest.fn() },
}));

const search = jest.mocked(hostModulePageApi.search);

function fetchSearch(q: string, init?: RequestInit) {
  return proxy(
    new NextRequest(
      `https://spoofed.example/.well-known/search?${new URLSearchParams({ q })}`,
      init,
    ),
  );
}

beforeEach(() => {
  search.mockReset().mockResolvedValue({ hits: [], partial: false });
});

it("returns Markdown with partial coverage and links at the configured public origin", async () => {
  search.mockResolvedValue({
    partial: true,
    hits: [
      {
        pathname: "/ru/blog/article",
        title: "Статья",
        snippet: "Описание статьи.",
      },
    ],
  });
  const response = await fetchSearch("статья", {
    headers: { Authorization: "Bearer example" },
  });
  const body = await response.text();
  expect(response.status).toBe(200);
  expect(response.headers.get("Content-Type")).toBe(
    "text/markdown; charset=utf-8",
  );
  expect(response.headers.get("Accept-Query")).toBe(
    "text/plain, application/json",
  );
  expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  expect(response.headers.get("X-Robots-Tag")).toBe("noindex");
  expect(body).toMatch(/^# Search results for: "статья"\n/);
  expect(body).toContain("Results cover part of the site.");
  expect(body).toContain("[Статья](<https://project.example/ru/blog/article>)");
  expect(body).toContain("Описание статьи.");
  expect(body).not.toContain("spoofed.example");
  expect(search).toHaveBeenCalledWith({
    q: "статья",
    signal: expect.any(AbortSignal),
  });
});

it("returns the search headers to HEAD without a body", async () => {
  const response = await fetchSearch("article", { method: "HEAD" });
  expect(response.status).toBe(200);
  expect(response.headers.get("Content-Type")).toBe(
    "text/markdown; charset=utf-8",
  );
  expect(await response.text()).toBe("");
});

it.each([
  ["application/json", JSON.stringify({ q: "framework" })],
  ["text/plain", "framework"],
])("accepts QUERY with %s", async (type, body) => {
  const response = await fetchSearch("ignored", {
    method: "QUERY",
    headers: { "Content-Type": type },
    body,
  });
  expect(response.status).toBe(200);
  expect(await response.text()).toMatch(/^# Search results for: "framework"\n/);
});

it("rejects malformed or oversized input without reaching Page", async () => {
  expect((await fetchSearch("[ ]")).status).toBe(400);
  expect((await fetchSearch("a".repeat(161))).status).toBe(400);
  expect((await fetchSearch("", { method: "POST" })).status).toBe(405);
  expect(
    (
      await fetchSearch("", {
        method: "QUERY",
        headers: { "Content-Type": "text/plain" },
        body: "a".repeat(1025),
      })
    ).status,
  ).toBe(413);
  expect(
    (
      await fetchSearch("", {
        method: "QUERY",
        headers: { "Content-Type": "application/json" },
        body: "{oops}",
      })
    ).status,
  ).toBe(400);
  expect(search).not.toHaveBeenCalled();
});

it("returns a retryable failure if Page cannot answer the search", async () => {
  search.mockRejectedValue(new Error("Private upstream detail"));
  const response = await fetchSearch("framework");
  expect(response.status).toBe(503);
  expect(response.headers.get("Retry-After")).toBe("30");
  expect(await response.text()).not.toContain("Private upstream detail");
});
