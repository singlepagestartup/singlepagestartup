import type { IPageContentResult } from "@sps/host/models/page/sdk/model";

jest.mock("@sps/shared-configuration", () => ({
  internationalization: {
    defaultLanguage: { code: "ru" },
    languages: [{ code: "ru" }, { code: "en" }],
  },
}));
jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  NEXT_PUBLIC_HOST_SERVICE_URL: "https://project.example",
}));
jest.mock("@sps/host/models/page/sdk/server", () => ({
  api: { content: jest.fn(), urls: jest.fn() },
}));
jest.mock("next/server", () => ({
  ...jest.requireActual("next/server"),
  after: jest.fn(),
}));
jest.mock("node:timers/promises", () => ({
  setTimeout: jest.fn(async () => {}),
}));

function page(
  language: string,
  title: string,
  text: string,
): IPageContentResult {
  return {
    language,
    blocks: [
      { type: "heading", level: 1, text: title },
      { type: "paragraph", text },
    ],
  };
}

async function fixture() {
  jest.resetModules();
  const { after } = await import("next/server");
  const { proxy } = await import("../../../proxy");
  const { NextRequest } = await import("next/server");
  const { api } = await import("@sps/host/models/page/sdk/server");
  const pending: (() => Promise<unknown>)[] = [];
  jest.mocked(after).mockImplementation((callback) => {
    if (typeof callback === "function") {
      pending.push(() => Promise.resolve(callback()));
    }
  });

  const content = jest.mocked(api.content);
  const urls = jest.mocked(api.urls);
  const homeEn = page(
    "en",
    "SinglePageStartup",
    "Framework for startup teams.",
  );
  const homeRu = page(
    "ru",
    "SinglePageStartup",
    "Фреймворк для запуска проектов.",
  );
  const article = page(
    "en",
    "Design workflow",
    "The framework includes tools for user interviews.",
  );
  content.mockImplementation(async ({ url }) => {
    if (url === "/en") {
      return homeEn;
    }
    if (url === "/ru") {
      return homeRu;
    }
    if (url === "/en/blog/design") {
      return article;
    }
    return undefined;
  });
  urls.mockResolvedValue([
    { pageId: "home", variant: "default", url: [] },
    { pageId: "blog", variant: "default", url: ["blog", "design"] },
    { pageId: "blog", variant: "default", url: ["blog", "design"] },
    { pageId: "noindex", variant: "noindex", url: ["hidden-content"] },
    { pageId: "private", variant: "hidden", url: ["private"] },
    { pageId: "admin", variant: "default", url: ["admin"] },
  ]);

  const fetchSearch = (q: string, init?: RequestInit) =>
    proxy(
      new NextRequest(
        `https://spoofed.example/.well-known/search?${new URLSearchParams({ q })}`,
        init,
      ),
    );
  const refresh = async () => {
    const callback = pending.shift();
    expect(callback).toBeDefined();
    await callback?.();
  };
  return { fetchSearch, pending, refresh, content, urls, article };
}

it("serves partial guest results on the first request while scheduling one catalogue refresh", async () => {
  const { fetchSearch, pending, content, urls } = await fixture();
  const [response, concurrent] = await Promise.all([
    fetchSearch("framework", { headers: { Authorization: "Bearer example" } }),
    fetchSearch("Фреймворк"),
  ]);
  const body = await response.text();
  expect(response.status).toBe(200);
  expect(response.headers.get("Content-Type")).toBe(
    "text/markdown; charset=utf-8",
  );
  expect(response.headers.get("Accept-Query")).toBe(
    "text/plain, application/json",
  );
  expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  expect(body).toMatch(/^# Search results for: "framework"\n/);
  expect(body).toContain("Results cover part of the site.");
  expect(body).toContain("[SinglePageStartup](<https://project.example/en>)");
  expect(body).toContain("Framework for startup teams.");
  expect(body).not.toContain("spoofed.example");
  expect(await concurrent.text()).toContain("<https://project.example/ru>");
  expect(content.mock.calls.map(([{ url }]) => url)).toEqual(["/ru", "/en"]);
  expect(pending).toHaveLength(1);
  expect(urls).not.toHaveBeenCalled();
});

it("reports partial coverage even when the initial index has no match", async () => {
  const { fetchSearch } = await fixture();
  const response = await fetchSearch("design");
  expect(response.status).toBe(200);
  expect(await response.text()).toContain("Results cover part of the site.");
});

it("indexes a blog URL once per language and discards it immediately after publication is revoked", async () => {
  const { fetchSearch, refresh, content, urls } = await fixture();
  await fetchSearch("design");
  await refresh();
  expect(urls).toHaveBeenCalledTimes(1);
  expect(content.mock.calls.map(([{ url }]) => url)).toEqual([
    "/ru",
    "/en",
    "/ru/blog/design",
    "/en/blog/design",
  ]);
  const hits = await (await fetchSearch("design")).text();
  expect(hits).toContain(
    "[Design workflow](<https://project.example/en/blog/design>)",
  );
  expect(hits).toContain("The framework includes tools for user interviews.");
  expect(hits).not.toContain("Results cover part of the site.");

  content.mockResolvedValueOnce(undefined);
  const revoked = await (await fetchSearch("design")).text();
  expect(revoked).toContain("No matching public pages.");
  expect(revoked).not.toContain("blog/design");
  expect(urls).toHaveBeenCalledTimes(1);
});

it("serves QUERY using the supported media types it advertises", async () => {
  const { fetchSearch } = await fixture();
  for (const [type, body] of [
    ["application/json", JSON.stringify({ q: "framework" })],
    ["text/plain", "framework"],
  ]) {
    const response = await fetchSearch("ignored", {
      method: "QUERY",
      headers: { "Content-Type": type },
      body,
    });
    expect(response.status).toBe(200);
    expect(await response.text()).toMatch(
      /^# Search results for: "framework"\n/,
    );
  }
});

it("rejects malformed or oversized input without starting a crawl", async () => {
  const { fetchSearch, pending, content } = await fixture();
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
  expect(content).not.toHaveBeenCalled();
  expect(pending).toHaveLength(0);
});

it("returns a retryable failure when no public content can be read", async () => {
  const { fetchSearch, content } = await fixture();
  content.mockRejectedValue(new Error("Private upstream detail"));
  const response = await fetchSearch("framework");
  expect(response.status).toBe(503);
  expect(response.headers.get("Retry-After")).toBe("30");
  expect(await response.text()).not.toContain("Private upstream detail");
});
