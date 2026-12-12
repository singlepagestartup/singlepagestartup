/**
 * Given a Host with a configured public SPS MCP endpoint.
 * When an agent reads the catalog and server card.
 * Then both describe the installation without contacting the MCP service.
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
  undefined,
  "",
  "http://connector.example/mcp",
  "https://user:password@connector.example/mcp",
  "https://connector.example/mcp?token=example",
  "https://connector.example/mcp#fragment",
  "https://connector.example/other",
])("returns 404 for absent or invalid endpoint %s", (endpoint) => {
  jest.replaceProperty(process, "env", {
    ...process.env,
    NEXT_PUBLIC_HOST_SERVICE_URL: "https://project.example",
    HOST_PUBLIC_MCP_URL: endpoint,
  });

  for (const response of [getCatalog(), getServerCard()]) {
    expect(response.status).toBe(404);
    expect(response.body).toBeNull();
    expect(response.headers.get("cache-control")).toBe("no-store");
  }
});
