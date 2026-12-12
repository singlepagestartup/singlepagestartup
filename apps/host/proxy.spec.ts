/**
 * BDD Suite: locale redirects preserve the browser origin.
 *
 * Given: requests arrive directly or through a proxy using an internal port.
 * When: locale proxy adds the default language prefix.
 * Then: redirects retain the public host, port, path and query parameters.
 */
import { NextRequest, NextResponse } from "next/server";
import { proxy } from "./proxy";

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

afterEach(() => jest.restoreAllMocks());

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
    expect(response.headers.get("vary")).toBe("RSC");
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
