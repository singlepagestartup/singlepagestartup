/**
 * BDD Suite: Host MCP discovery.
 *
 * Given: a Host with a configured SPS MCP endpoint.
 * When: an agent reads the catalog and server card.
 * Then: both describe the installation if its configuration allows discovery.
 */
import { GET as getCatalog } from "./route";
import { GET as getServerCard } from "../mcp/server-card.json/route";

jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  get NEXT_PUBLIC_HOST_SERVICE_URL() {
    return process.env.NEXT_PUBLIC_HOST_SERVICE_URL;
  },
}));

afterEach(() => jest.restoreAllMocks());

it.each([
  ["project.example", "https://connector.example/mcp"],
  ["preview.example", "https://preview-connector.example/mcp/"],
])("publishes a catalog and a linked card for %s", async (host, endpoint) => {
  jest.replaceProperty(process, "env", {
    ...process.env,
    NODE_ENV: "production",
    NEXT_PUBLIC_HOST_SERVICE_URL: `https://${host}`,
    HOST_PUBLIC_MCP_URL: endpoint,
  });
  const fetch = jest.spyOn(globalThis, "fetch");

  const catalog = getCatalog();
  const card = getServerCard();
  expect(catalog.status).toBe(200);
  expect(catalog.headers.get("content-type")).toBe(
    "application/ai-catalog+json",
  );
  expect(catalog.headers.get("access-control-allow-origin")).toBe("*");
  expect(await catalog.json()).toEqual({
    specVersion: "0.9",
    host: { displayName: host, identifier: host },
    entries: [
      {
        identifier: `urn:air:${host}:server:mcp`,
        displayName: `${host} MCP`,
        type: card.headers.get("content-type"),
        url: `https://${host}/.well-known/mcp/server-card.json`,
      },
    ],
  });

  expect(card.status).toBe(200);
  expect(card.headers.get("content-type")).toBe(
    "application/mcp-server-card+json",
  );
  expect(await card.json()).toEqual({
    serverInfo: { name: "singlepagestartup-mcp", version: "1.0.0" },
    transport: {
      type: "streamable-http",
      endpoint: endpoint.replace(/\/$/, ""),
    },
    capabilities: { tools: true, resources: true, prompts: true },
  });
  expect(fetch).not.toHaveBeenCalled();
});

it.each([
  ["localhost", "http://localhost:3001/mcp", "http://localhost:3001/mcp"],
  ["127.0.0.1", "http://127.0.0.1:3001/mcp/", "http://127.0.0.1:3001/mcp"],
  ["[::1]", "http://[::1]:3001/mcp", "http://[::1]:3001/mcp"],
  ["localhost", "http://localhost:3001", "http://localhost:3001/mcp"],
  ["localhost", "http://127.0.0.1:3001/", "http://127.0.0.1:3001/mcp"],
])(
  "publishes a development catalog for %s with %s",
  async (host, endpoint, expectedEndpoint) => {
    const hostUrl = `http://${host}:3000`;
    jest.replaceProperty(process, "env", {
      ...process.env,
      NODE_ENV: "development",
      NEXT_PUBLIC_HOST_SERVICE_URL: hostUrl,
      HOST_PUBLIC_MCP_URL: endpoint,
    });

    const catalog = getCatalog();
    const card = getServerCard();
    expect(catalog.status).toBe(200);
    expect(card.status).toBe(200);
    expect(await catalog.json()).toMatchObject({
      entries: [{ url: `${hostUrl}/.well-known/mcp/server-card.json` }],
    });
    expect(await card.json()).toMatchObject({
      transport: { type: "streamable-http", endpoint: expectedEndpoint },
    });
  },
);

it.each([
  undefined,
  "",
  "http://connector.example/mcp",
  "https://connector.example",
  "https://user:password@connector.example/mcp",
  "https://connector.example/mcp?token=example",
  "https://connector.example/mcp#fragment",
  "https://connector.example/other",
])("returns 404 for absent or invalid endpoint %s", (endpoint) => {
  jest.replaceProperty(process, "env", {
    ...process.env,
    NODE_ENV: "production",
    NEXT_PUBLIC_HOST_SERVICE_URL: "https://project.example",
    HOST_PUBLIC_MCP_URL: endpoint,
  });

  for (const response of [getCatalog(), getServerCard()]) {
    expect(response.status).toBe(404);
    expect(response.body).toBeNull();
    expect(response.headers.get("cache-control")).toBe("no-store");
  }
});

it.each([
  ["production", "http://localhost:3000", "http://localhost:3001/mcp"],
  ["production", "https://localhost:3000", "http://localhost:3001/mcp"],
  ["production", "https://localhost:3000", "https://localhost:3001"],
  [
    "development",
    "https://project.tunnel.example",
    "http://localhost:3001/mcp",
  ],
  ["development", "http://192.168.1.10:3000", "https://connector.example/mcp"],
  ["development", "http://127.1:3000", "http://localhost:3001/mcp"],
  ["development", "http://localhost:3000", ""],
  ["development", "http://localhost:3000", "http://localhost.example:3001/mcp"],
  ["development", "http://localhost:3000", "http://localhost.:3001/mcp"],
  ["development", "http://localhost:3000", "http://127.1:3001/mcp"],
  ["development", "http://localhost:3000", "http:///localhost:3001/mcp"],
  [
    "development",
    "http://localhost:3000",
    "http://user:pass@localhost:3001/mcp",
  ],
  [
    "development",
    "http://localhost:3000",
    "http://localhost:3001/mcp?token=abc",
  ],
  [
    "development",
    "http://localhost:3000",
    "http://localhost:3001/mcp#fragment",
  ],
  [
    "development",
    "http://localhost:3000",
    "http://localhost:3001/other/../mcp",
  ],
  ["development", "http://localhost:3000", "http://localhost:3001/other"],
  ["development", "http://localhost:3000", "https://connector.example"],
] as const)(
  "returns 404 in %s for Host %s with endpoint %s",
  (mode, host, endpoint) => {
    jest.replaceProperty(process, "env", {
      ...process.env,
      NODE_ENV: mode,
      NEXT_PUBLIC_HOST_SERVICE_URL: host,
      HOST_PUBLIC_MCP_URL: endpoint,
    });

    expect(getCatalog().status).toBe(404);
    expect(getServerCard().status).toBe(404);
  },
);
