import { GET, HEAD } from "./route";

jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  get NEXT_PUBLIC_HOST_SERVICE_URL() {
    return process.env.NEXT_PUBLIC_HOST_SERVICE_URL;
  },
}));

afterEach(() => jest.restoreAllMocks());

it.each([
  [
    "production",
    "https://project.example",
    "https://CONNECTOR.example:443/mcp/",
    "https://connector.example/mcp",
  ],
  [
    "development",
    "http://localhost:3000",
    "http://127.0.0.1:3001",
    "http://127.0.0.1:3001/mcp",
  ],
] as const)(
  "publishes a Linkset and matching HEAD in %s",
  async (mode, host, configuredEndpoint, endpoint) => {
    jest.replaceProperty(process, "env", {
      ...process.env,
      NODE_ENV: mode,
      NEXT_PUBLIC_HOST_SERVICE_URL: host,
      HOST_PUBLIC_MCP_URL: configuredEndpoint,
    });
    const fetch = jest.spyOn(globalThis, "fetch");

    const catalog = GET();
    const head = HEAD();

    for (const response of [catalog, head]) {
      expect(response.status).toBe(200);
      expect(response.headers.get("link")).toBe(
        '</.well-known/api-catalog>; rel="api-catalog"; type="application/linkset+json"',
      );
      expect(response.headers.get("content-type")).toBe(
        'application/linkset+json; profile="https://www.rfc-editor.org/info/rfc9727"',
      );
      expect(response.headers.get("cache-control")).toBe(
        "public, max-age=0, s-maxage=60",
      );
      expect(response.headers.get("access-control-allow-origin")).toBe("*");
      expect(response.headers.get("set-cookie")).toBeNull();
    }
    expect(head.body).toBeNull();
    expect(await catalog.json()).toEqual({
      linkset: [
        {
          anchor: `${host}/.well-known/api-catalog`,
          item: [{ href: endpoint }],
        },
        {
          anchor: endpoint,
          "service-desc": [
            {
              href: `${new URL(endpoint).origin}/.well-known/mcp/server-card.json`,
              type: "application/mcp-server-card+json",
            },
          ],
        },
      ],
    });
    expect(fetch).not.toHaveBeenCalled();
  },
);

it.each([
  ["production", "https://project.example", undefined],
  ["production", "https://project.example", ""],
  ["production", "https://project.example", "http://127.0.0.1:3001/mcp"],
  [
    "production",
    "https://project.example",
    "https://connector.example/mcp?token=example",
  ],
  [
    "production",
    "https://project.example",
    "https://user:pass@connector.example/mcp",
  ],
  [
    "development",
    "https://project.tunnel.example",
    "http://localhost:3001/mcp",
  ],
] as const)(
  "returns 404 for %s Host %s with endpoint %s",
  (mode, host, endpoint) => {
    jest.replaceProperty(process, "env", {
      ...process.env,
      NODE_ENV: mode,
      NEXT_PUBLIC_HOST_SERVICE_URL: host,
      HOST_PUBLIC_MCP_URL: endpoint,
      MCP_SERVICE_PUBLIC_URL: "http://private-connector.example/mcp",
    });

    for (const response of [GET(), HEAD()]) {
      expect(response.status).toBe(404);
      expect(response.body).toBeNull();
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(response.headers.get("link")).toBeNull();
    }
  },
);
