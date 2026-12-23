/**
 * BDD Suite: locale redirects preserve the browser origin.
 *
 * Given: requests arrive directly or through a proxy using an internal port.
 * When: locale proxy adds the default language prefix.
 * Then: redirects retain the public host, port, path and query parameters.
 */
import { NextRequest, NextResponse } from "next/server";
import { api as hostModulePageApi } from "@sps/host/models/page/sdk/server";
import { config, proxy } from "./proxy";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";

jest.mock("@sps/shared-configuration", () => ({
  internationalization: {
    defaultLanguage: { code: "ru" },
    languages: [{ code: "ru" }, { code: "en" }],
  },
}));
jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  get NEXT_PUBLIC_HOST_SERVICE_URL() {
    return (
      process.env.NEXT_PUBLIC_HOST_SERVICE_URL ?? "https://project.example"
    );
  },
}));
jest.mock("@sps/host/models/page/sdk/server", () => ({
  api: { content: jest.fn(), redirectByUrl: jest.fn(async () => undefined) },
}));

beforeEach(() => {
  jest.replaceProperty(process, "env", {
    ...process.env,
    HOST_SERVICE_REVALIDATION_SECRET: "test",
  });
});
afterEach(() => jest.restoreAllMocks());

it.each(["/ru", "/en/blog/article?_rsc=render"])(
  "keeps %s dynamic when the Host cannot receive invalidations",
  async (path) => {
    delete process.env.HOST_SERVICE_REVALIDATION_SECRET;
    const url = new URL(path, "https://project.example");
    const response = await proxy(new NextRequest(url));
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("x-middleware-rewrite")).toBe(
      url.href.replace(/\/(en|ru)\b/, "/$1/api/render"),
    );
    expect(
      (
        await proxy(new NextRequest("https://project.example/ru/admin"))
      ).headers.get("x-middleware-next"),
    ).toBe("1");
  },
);

it("keeps the internal renderer out of public navigation", async () => {
  const response = await proxy(
    new NextRequest("https://project.example/en/api/render/page"),
  );
  expect(response.status).toBe(404);
});

it("keeps the rewrite internal when Next normalizes the loopback host", async () => {
  delete process.env.HOST_SERVICE_REVALIDATION_SECRET;
  const url = "http://127.0.0.1:3100/ru";
  const request = new NextRequest(url);
  Object.defineProperty(request, "url", { value: url });
  const response = await proxy(request);
  expect(response.headers.get("x-middleware-rewrite")).toBe(
    url + "/api/render",
  );
});

describe("Locale redirects preserve the browser origin", () => {
  it.each(["127.0.0.1:3000", "localhost:3000"])(
    "keeps %s when Next normalizes nextUrl to localhost",
    async (host) => {
      const request = new NextRequest("http://localhost:3000/?check=origin", {
        headers: { host },
      });
      const response = await proxy(request);
      expect(response.status).toBe(308);
      expect(response.headers.get("location")).toBe(
        `http://${host}/ru?check=origin`,
      );
    },
  );

  it.each([
    [
      "singlepagestartup.com",
      "https://singlepagestartup.com/ru/account/profile?view=list",
    ],
    [
      "singlepagestartup.com:443",
      "https://singlepagestartup.com/ru/account/profile?view=list",
    ],
    [
      "singlepagestartup.com:8443",
      "https://singlepagestartup.com:8443/ru/account/profile?view=list",
    ],
  ])("uses public authority %s behind a proxy", async (host, location) => {
    const request = new NextRequest(
      "https://localhost:3000/account/profile?view=list",
      { headers: { host } },
    );

    const response = await proxy(request);

    expect(response.headers.get("location")).toBe(location);
  });

  it("keeps the request origin when no Host header is available", async () => {
    const response = await proxy(
      new NextRequest("http://localhost:3000/?check=origin"),
    );

    expect(response.headers.get("location")).toBe(
      "http://localhost:3000/ru?check=origin",
    );
  });

  it.each([
    ["/framework", "/ru/framework"],
    ["/framework/modules", "/ru/framework/modules"],
  ])("moves %s to %s and preserves the query", async (path, target) => {
    const response = await proxy(
      new NextRequest(`http://localhost:3000${path}?from=menu`),
    );
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe(
      `http://localhost:3000${target}?from=menu`,
    );
  });

  it.each(["/ru", "/ru/framework", "/en/framework/", "/en/framework/modules"])(
    "serves %s directly",
    async (path) => {
      const response = await proxy(
        new NextRequest(`http://localhost:3000${path}?from=menu`),
      );
      expect(response.headers.get("location")).toBeNull();
      expect(response.headers.get("x-middleware-next")).toBe("1");
    },
  );

  it("does not redirect an already localized route", async () => {
    const response = await proxy(
      new NextRequest("http://127.0.0.1:3000/ru/account/profile"),
    );
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });
});

describe("public MCP discovery", () => {
  const aiCatalogLink =
    '</.well-known/ai-catalog.json>; rel="ai-catalog"; type="application/ai-catalog+json"';
  const apiCatalogLink =
    '</.well-known/api-catalog>; rel="api-catalog"; type="application/linkset+json"';

  it.each([
    "/.well-known/ai-catalog.json",
    "/.well-known/api-catalog",
    "/.well-known/mcp/server-card.json",
  ])("passes %s through at the origin root", async (pathname) => {
    const response = await proxy(
      new NextRequest(`https://project.example${pathname}`),
    );
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("keeps locale routing for other well-known paths", async () => {
    const response = await proxy(
      new NextRequest("https://project.example/.well-known/another.json"),
    );
    expect(response.headers.get("location")).toBe(
      "https://project.example/ru/.well-known/another.json",
    );
  });

  it.each([undefined, "", "http://connector.example/mcp"])(
    "omits both catalog links for absent or invalid endpoint %s",
    async (endpoint) => {
      jest.replaceProperty(process, "env", {
        ...process.env,
        NODE_ENV: "production",
        NEXT_PUBLIC_HOST_SERVICE_URL: "https://project.example",
        HOST_PUBLIC_MCP_URL: endpoint,
      });
      for (const pathname of ["/", "/ru", "/en"]) {
        const response = await proxy(
          new NextRequest(`https://project.example${pathname}`),
        );
        expect(response.headers.get("link")).toBeNull();
      }
    },
  );

  it("advertises both catalogs on the redirect and localized homepages", async () => {
    jest.replaceProperty(process, "env", {
      ...process.env,
      NODE_ENV: "production",
      NEXT_PUBLIC_HOST_SERVICE_URL: "https://project.example",
      HOST_PUBLIC_MCP_URL: "https://connector.example/mcp",
    });
    const fetch = jest.spyOn(globalThis, "fetch");
    const root = await proxy(new NextRequest("https://project.example/"));

    expect(root.status).toBe(308);
    expect(root.headers.get("location")).toBe("https://project.example/ru");
    expect(root.headers.get("link")).toBe(
      `${aiCatalogLink}, ${apiCatalogLink}`,
    );
    for (const pathname of ["/ru", "/en"]) {
      const response = await proxy(
        new NextRequest(`https://project.example${pathname}`),
      );
      expect(response.headers.get("location")).toBeNull();
      expect(response.headers.get("link")).toBe(
        `${aiCatalogLink}, ${apiCatalogLink}`,
      );
    }
    for (const pathname of [
      "/ru/about",
      "/framework",
      "/ru/framework",
      "/en/framework/",
    ]) {
      const response = await proxy(
        new NextRequest(`https://project.example${pathname}`),
      );
      expect(response.headers.get("link")).toBeNull();
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it("preserves existing Link and other headers when advertising catalogs", async () => {
    jest.replaceProperty(process, "env", {
      ...process.env,
      NODE_ENV: "production",
      NEXT_PUBLIC_HOST_SERVICE_URL: "https://project.example",
      HOST_PUBLIC_MCP_URL: "https://connector.example/mcp",
    });
    const preload = '</fonts/site.woff2>; rel="preload"; as="font"';
    const next = new NextResponse(null, {
      headers: { Link: preload, Vary: "RSC" },
    });
    jest.spyOn(NextResponse, "next").mockReturnValue(next);

    const response = await proxy(new NextRequest("https://project.example/ru"));

    expect(response.headers.get("link")).toBe(
      `${preload}, ${aiCatalogLink}, ${apiCatalogLink}`,
    );
    expect(response.headers.get("vary")).toBe(
      "RSC, Accept, Purpose, Sec-Purpose",
    );
  });

  it("advertises both catalogs for a loopback MCP endpoint in development", async () => {
    jest.replaceProperty(process, "env", {
      ...process.env,
      NODE_ENV: "development",
      NEXT_PUBLIC_HOST_SERVICE_URL: "http://localhost:3000",
      HOST_PUBLIC_MCP_URL: "http://localhost:3001",
    });

    const response = await proxy(new NextRequest("http://localhost:3000/ru"));
    expect(response.headers.get("link")).toBe(
      `${aiCatalogLink}, ${apiCatalogLink}`,
    );
  });

  it.each([
    ["development", "https://project.tunnel.example"],
    ["production", "https://localhost:3000"],
  ] as const)(
    "omits the loopback HTTP catalog link in %s at %s",
    async (mode, host) => {
      jest.replaceProperty(process, "env", {
        ...process.env,
        NODE_ENV: mode,
        NEXT_PUBLIC_HOST_SERVICE_URL: host,
        HOST_PUBLIC_MCP_URL: "http://localhost:3001/mcp",
      });

      const response = await proxy(new NextRequest(`${host}/ru`));
      expect(response.headers.get("link")).toBeNull();
    },
  );
});

describe("public Markdown at the HTML pathname", () => {
  const content = jest.mocked(hostModulePageApi.content);

  beforeEach(() => {
    content.mockReset().mockResolvedValue({
      language: "ru",
      blocks: [{ type: "heading", level: 1, text: "Проект" }],
    });
  });

  it.each([
    "text/markdown",
    "TEXT/MARKDOWN; q=1",
    "text/html;q=0.1, text/markdown;q=0.5",
    "text/markdown, text/html",
    "text/markdown, */*",
    "text/*;q=1, text/html;q=0, text/markdown;q=0.9",
  ])("selects Markdown for %s", async (accept) => {
    const response = await proxy(
      new NextRequest("https://project.example/ru", {
        headers: { Accept: accept },
      }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe(
      "text/markdown; charset=utf-8",
    );
    expect(response.headers.get("Content-Language")).toBe("ru");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(response.headers.get("Vary")).toContain("Accept");
    expect(response.headers.get("Vary")).toContain("RSC");
    expect(await response.text()).toContain("# Проект\n");
    expect(content).toHaveBeenCalledWith({ url: "/ru" });
  });

  it.each([
    "",
    "*/*",
    "text/*",
    "text/markdown;q=0, text/*;q=1",
    "text/html, text/markdown",
    "text/html;q=1, text/markdown;q=0.9",
    "text/markdown;q=invalid",
  ])("continues to HTML for %s", async (accept) => {
    const response = await proxy(
      new NextRequest("https://project.example/ru", {
        headers: { Accept: accept },
      }),
    );
    expect(response.headers.get("Vary")).toContain("Accept");
    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(content).not.toHaveBeenCalled();
  });

  it.each([
    ["/ru?_rsc=abc", {}],
    ["/ru", { RSC: "1" }],
    ["/ru", { "Next-Router-Prefetch": "1" }],
    ["/ru", { "Next-Router-Segment-Prefetch": "/_tree" }],
    ["/ru", { "Sec-Purpose": "prefetch;prerender" }],
    ["/ru/admin/orders", {}],
    ["/ru/%61dmin/orders", {}],
    ["/ru/api/private", {}],
    ["/ru/images/icon.png", {}],
    ["/ru/robots.txt", {}],
    ["/.well-known/api-catalog", {}],
    ["/.well-known/agent-skills/index.json", {}],
  ])(
    "excludes navigation, admin and service request %s %j",
    async (path, headers) => {
      const response = await proxy(
        new NextRequest(`https://project.example${path}`, {
          headers: { ...headers, Accept: "text/markdown" },
        }),
      );
      expect(response.headers.get("x-middleware-next")).toBe("1");
      expect(content).not.toHaveBeenCalled();
    },
  );

  it("preserves locale redirects before Markdown negotiation", async () => {
    const response = await proxy(
      new NextRequest("https://project.example/framework?a=b", {
        headers: { Accept: "text/markdown" },
      }),
    );
    expect(response.status).toBe(308);
    expect(response.headers.get("Location")).toBe(
      "https://project.example/ru/framework?a=b",
    );
    expect(content).not.toHaveBeenCalled();
  });

  it("redirects the origin root to the default language with an explicit Markdown request", async () => {
    const response = await proxy(
      new NextRequest("https://project.example/", {
        headers: { Accept: "text/markdown" },
      }),
    );
    expect(response.status).toBe(308);
    expect(response.headers.get("Location")).toBe("https://project.example/ru");
    expect(content).not.toHaveBeenCalled();
  });

  it("renders guest text with trusted links even for credentialed requests", async () => {
    jest.replaceProperty(process, "env", {
      ...process.env,
      NEXT_PUBLIC_HOST_SERVICE_URL: "https://project.example",
    });
    content.mockResolvedValue({
      language: "en",
      blocks: [
        { type: "heading", level: 1, text: "Project [demo]" },
        { type: "paragraph", text: "<code>Guest</code> text." },
        { type: "link", text: "Go", href: "/en/go" },
        { type: "link", text: "Invalid", href: "javascript:alert(1)" },
        {
          type: "list",
          ordered: true,
          items: [
            [
              { type: "paragraph", text: "First item" },
              {
                type: "list",
                ordered: false,
                items: [[{ type: "paragraph", text: "Nested" }]],
              },
            ],
          ],
        },
      ],
    });
    const response = await proxy(
      new NextRequest("https://internal.example/en/demo?preview=true", {
        headers: {
          Accept: "text/markdown",
          Host: "spoofed.example",
          "X-Forwarded-Host": "spoofed.example",
          Cookie: "rbac.subject.jwt=example",
          Authorization: "Bearer example",
        },
      }),
    );
    const body = await response.text();

    expect(content).toHaveBeenCalledWith({ url: "/en/demo" });
    expect(body).toContain(
      'endpoint: "https://project.example/.well-known/search?q={query}"',
    );
    expect(body).toContain("# Project \\[demo\\]");
    expect(body).toContain("\\<code\\>Guest\\</code\\> text.");
    expect(body).toContain("[Go](<https://project.example/en/go>)");
    expect(body).toContain("1. First item\n\n   - Nested");
    expect(body).not.toMatch(/spoofed|internal|javascript:|preview|Invalid/);
  });

  it("reports matching HEAD headers without a body", async () => {
    const response = await proxy(
      new NextRequest("https://project.example/ru", {
        method: "HEAD",
        headers: { Accept: "text/markdown" },
      }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toContain("text/markdown");
    expect(await response.text()).toBe("");
  });

  it("fails closed and rereads publication state after a successful read", async () => {
    const request = new NextRequest("https://project.example/ru", {
      headers: { Accept: "text/markdown" },
    });
    expect((await proxy(request)).status).toBe(200);
    content.mockResolvedValueOnce(undefined);
    const missing = await proxy(request);
    expect(missing.status).toBe(404);
    expect(missing.headers.get("Cache-Control")).toBe("private, no-store");
    expect(missing.headers.get("X-Robots-Tag")).toBe("noindex");
    expect(await missing.text()).not.toContain("Проект");
    content.mockRejectedValueOnce(new Error("internal error"));
    const failed = await proxy(request);
    expect(failed.status).toBe(503);
    expect(await failed.text()).not.toContain("internal error");
  });
});

describe("IndexNow verification before localization", () => {
  const deployment = process.env.NEXT_DEPLOYMENT_ID;
  const original = process.env.INDEXNOW_KEY;
  afterEach(() => {
    if (deployment === undefined) delete process.env.NEXT_DEPLOYMENT_ID;
    else process.env.NEXT_DEPLOYMENT_ID = deployment;
    if (original === undefined) delete process.env.INDEXNOW_KEY;
    else process.env.INDEXNOW_KEY = original;
  });
  const request = (path: string, method = "GET") =>
    proxy(
      new NextRequest("https://example.test" + path, {
        method,
        headers: { accept: "text/markdown" },
      }),
    );
  it.each(["api-1234", "robots-key", "sitemap-new", "a".repeat(128)])(
    "serves only the current key %s for GET and HEAD",
    async (key) => {
      process.env.INDEXNOW_KEY = key;
      process.env.NEXT_DEPLOYMENT_ID = "current-release";
      const path = "/" + key + ".txt";
      expect(unstable_doesMiddlewareMatch({ config, url: path })).toBe(true);
      for (const method of ["GET", "HEAD"]) {
        const response = await request(path, method);
        expect(response.status).toBe(200);
        expect(response.headers.get("content-type")).toBe(
          "text/plain; charset=utf-8",
        );
        expect(response.headers.get("cache-control")).toBe("no-store");
        expect(response.headers.has("location")).toBe(false);
        expect(response.headers.get("x-sps-deployment")).toBe(
          "current-release",
        );
        expect(await response.text()).toBe(method === "GET" ? key : "");
      }
    },
  );
  it("stops serving the previous key after rotation or removal", async () => {
    process.env.INDEXNOW_KEY = "first-key";
    expect(await (await request("/first-key.txt")).text()).toBe("first-key");
    process.env.INDEXNOW_KEY = "second-key";
    expect((await request("/first-key.txt")).status).toBe(308);
    expect(await (await request("/second-key.txt")).text()).toBe("second-key");
    expect((await request("/second-key.txt", "POST")).status).toBe(308);
    expect(await (await request("/ru/second-key.txt")).text()).toBe("");
    delete process.env.INDEXNOW_KEY;
    expect((await request("/second-key.txt")).status).toBe(308);
  });
  it.each(["short", "key_name", "a".repeat(129)])(
    "never verifies malformed key %s",
    async (key) => {
      process.env.INDEXNOW_KEY = key;
      expect((await request("/" + key + ".txt")).status).toBe(308);
    },
  );
});

describe("Permanent Page redirects before locale and content negotiation", () => {
  it.each([
    ["/apiary", true],
    ["/images-old", true],
    ["/robots.txt", false],
    ["/sitemap.xml", false],
    ["/api/test", false],
    ["/_next/static/foo", false],
  ] as const)(
    "matches page names without capturing system paths at %s",
    (url, expected) => {
      expect(unstable_doesMiddlewareMatch({ config, url })).toBe(expected);
    },
  );

  const lookup = jest.mocked(hostModulePageApi.redirectByUrl);
  beforeEach(() => lookup.mockClear());

  it.each([
    ["/old", 301, "GET", "text/html", "/ru/blog"],
    ["/en/old", 308, "HEAD", "text/html", "/en/blog"],
    ["/ru/old", 301, "GET", "text/markdown", "/ru/blog"],
    ["/ru/old", 308, "GET", "text/x-component", "/ru/blog"],
  ] as const)(
    "moves %s with %i for %s %s",
    async (source, status, method, accept, path) => {
      lookup.mockResolvedValueOnce({
        status,
        destination: "/blog?from=page#main",
      });
      const request = new NextRequest(
        "https://localhost:3000" + source + "?utm=test&from=old",
        {
          method,
          headers: {
            host: "project.example",
            accept,
            ...(accept === "text/x-component" ? { RSC: "1" } : {}),
          },
        },
      );
      const result = await proxy(request);
      expect(result.status).toBe(status);
      expect(result.headers.get("location")).toBe(
        "https://project.example" + path + "?utm=test&from=page#main",
      );
      expect(lookup).toHaveBeenCalledWith(source);
    },
  );

  it("does not turn a lookup failure into an outage of unrelated pages", async () => {
    lookup.mockRejectedValueOnce(new Error("timeout"));
    const response = await proxy(
      new NextRequest("https://project.example/ru/blog"),
    );
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it.each([
    "/ru/admin",
    "/ru/api/private",
    "/ru/images/icon.png",
    "/sitemap.xml",
  ])("skips %s", async (pathname) => {
    await proxy(new NextRequest("https://project.example" + pathname));
    expect(lookup).not.toHaveBeenCalled();
  });
});
