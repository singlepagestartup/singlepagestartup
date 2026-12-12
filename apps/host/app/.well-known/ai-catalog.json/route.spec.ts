/**
 * BDD Suite: Host MCP discovery.
 *
 * Given: a Host with a configured SPS MCP endpoint.
 * When: an agent reads the catalog and server card.
 * Then: the catalog links to the MCP origin and the Host card returns its metadata.
 */
import { MCP_SERVER_CARD_MEDIA_TYPE } from "@sps/shared-utils";
import { GET as getCatalog } from "./route";
import { GET as getServerCard } from "../mcp/server-card.json/route";

jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  get NEXT_PUBLIC_HOST_SERVICE_URL() {
    return process.env.NEXT_PUBLIC_HOST_SERVICE_URL;
  },
}));

afterEach(() => jest.restoreAllMocks());

const validCard = {
  serverInfo: { name: "example-connector", version: "2.5.0" },
  transport: {
    type: "streamable-http",
    endpoint: "https://connector.example/mcp",
  },
  capabilities: { tools: true, prompts: false },
};

function upstreamCard(card: unknown) {
  return Response.json(card, {
    headers: {
      "Content-Type": `${MCP_SERVER_CARD_MEDIA_TYPE}; charset=utf-8`,
      "Set-Cookie": "upstream-session=example",
    },
  });
}

it.each([
  ["project.example", "https://connector.example/mcp"],
  ["preview.example", "HTTPS://PREVIEW-CONNECTOR.example/mcp/"],
])("publishes a catalog and a linked card for %s", async (host, endpoint) => {
  jest.replaceProperty(process, "env", {
    ...process.env,
    NODE_ENV: "production",
    NEXT_PUBLIC_HOST_SERVICE_URL: `https://${host}`,
    HOST_PUBLIC_MCP_URL: endpoint,
  });
  const endpointUrl = new URL(endpoint);
  endpointUrl.pathname = "/mcp";
  const cardUrl = new URL("/.well-known/mcp/server-card.json", endpointUrl);
  const payload = {
    ...validCard,
    transport: { ...validCard.transport, endpoint: endpointUrl.href },
  };
  const fetch = jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(upstreamCard(payload));

  const catalog = getCatalog();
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
        type: MCP_SERVER_CARD_MEDIA_TYPE,
        url: cardUrl.href,
      },
    ],
  });
  expect(fetch).not.toHaveBeenCalled();

  const card = await getServerCard();
  expect(card.status).toBe(200);
  expect(card.headers.get("content-type")).toBe(MCP_SERVER_CARD_MEDIA_TYPE);
  expect(card.headers.get("access-control-allow-origin")).toBe("*");
  expect(card.headers.get("set-cookie")).toBeNull();
  expect(await card.json()).toEqual(payload);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch).toHaveBeenCalledWith(cardUrl, {
    headers: { Accept: MCP_SERVER_CARD_MEDIA_TYPE },
    credentials: "omit",
    redirect: "error",
    cache: "no-store",
    signal: expect.any(AbortSignal),
  });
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

    const fetch = jest.spyOn(globalThis, "fetch").mockResolvedValue(
      upstreamCard({
        ...validCard,
        transport: { ...validCard.transport, endpoint: expectedEndpoint },
      }),
    );
    const catalog = getCatalog();
    expect(catalog.status).toBe(200);
    expect(await catalog.json()).toMatchObject({
      entries: [
        {
          url: new URL("/.well-known/mcp/server-card.json", expectedEndpoint)
            .href,
        },
      ],
    });
    expect(fetch).not.toHaveBeenCalled();
    expect((await getServerCard()).status).toBe(200);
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
  "https://connector.example/other/../mcp",
])("returns 404 for absent or invalid endpoint %s", async (endpoint) => {
  jest.replaceProperty(process, "env", {
    ...process.env,
    NODE_ENV: "production",
    NEXT_PUBLIC_HOST_SERVICE_URL: "https://project.example",
    HOST_PUBLIC_MCP_URL: endpoint,
  });

  const fetch = jest.spyOn(globalThis, "fetch");
  for (const response of [getCatalog(), await getServerCard()]) {
    expect(response.status).toBe(404);
    expect(response.body).toBeNull();
    expect(response.headers.get("cache-control")).toBe("no-store");
  }
  expect(fetch).not.toHaveBeenCalled();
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
  async (mode, host, endpoint) => {
    jest.replaceProperty(process, "env", {
      ...process.env,
      NODE_ENV: mode,
      NEXT_PUBLIC_HOST_SERVICE_URL: host,
      HOST_PUBLIC_MCP_URL: endpoint,
    });

    expect(getCatalog().status).toBe(404);
    expect((await getServerCard()).status).toBe(404);
  },
);

it.each([
  ["development", "http://127.0.0.1:3001/mcp", 200],
  ["development", "http://127.0.0.1:3002/mcp", 502],
  ["development", "https://127.0.0.1:3001/mcp", 502],
  ["development", "http://127.0.0.1:3001/other/../mcp", 502],
  ["production", "https://127.0.0.1:3001/mcp", 502],
] as const)(
  "in %s validates MCP's reported endpoint %s",
  async (mode, endpoint, status) => {
    const protocol = mode === "development" ? "http" : "https";
    jest.replaceProperty(process, "env", {
      ...process.env,
      NODE_ENV: mode,
      NEXT_PUBLIC_HOST_SERVICE_URL: `${protocol}://localhost:3000`,
      HOST_PUBLIC_MCP_URL:
        mode === "development"
          ? "http://localhost:3001"
          : "https://localhost:3001/mcp",
    });
    const payload = {
      ...validCard,
      transport: { ...validCard.transport, endpoint },
    };
    jest.spyOn(globalThis, "fetch").mockResolvedValue(upstreamCard(payload));

    const response = await getServerCard();
    expect(response.status).toBe(status);
    if (status === 200) {
      expect(await response.json()).toEqual(payload);
    }
  },
);

describe("Host server card upstream failures", () => {
  beforeEach(() => {
    jest.replaceProperty(process, "env", {
      ...process.env,
      NODE_ENV: "production",
      NEXT_PUBLIC_HOST_SERVICE_URL: "https://project.example",
      HOST_PUBLIC_MCP_URL: validCard.transport.endpoint,
    });
  });

  it.each([
    ["non-success status", () => new Response(null, { status: 404 })],
    ["redirect", () => Response.redirect("https://other.example/card")],
    ["wrong media type", () => Response.json(validCard)],
    [
      "invalid JSON",
      () =>
        new Response("{", {
          headers: { "Content-Type": MCP_SERVER_CARD_MEDIA_TYPE },
        }),
    ],
    [
      "missing server version",
      () => upstreamCard({ ...validCard, serverInfo: { name: "example" } }),
    ],
    [
      "wrong transport type",
      () =>
        upstreamCard({
          ...validCard,
          transport: { ...validCard.transport, type: "sse" },
        }),
    ],
    [
      "wrong endpoint",
      () =>
        upstreamCard({
          ...validCard,
          transport: {
            ...validCard.transport,
            endpoint: "https://other.example/mcp",
          },
        }),
    ],
    [
      "non-boolean capability",
      () => upstreamCard({ ...validCard, capabilities: { tools: "true" } }),
    ],
  ])("returns 502 for %s", async (_label, upstream) => {
    jest.spyOn(globalThis, "fetch").mockResolvedValue(upstream());
    const response = await getServerCard();
    expect(response.status).toBe(502);
    expect(response.body).toBeNull();
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("bounds the upstream read and returns 502 on timeout", async () => {
    const reason = new DOMException("timeout", "TimeoutError");
    const timeout = jest
      .spyOn(AbortSignal, "timeout")
      .mockReturnValue(AbortSignal.abort(reason));
    jest.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
      throw init?.signal?.reason;
    });

    const response = await getServerCard();
    expect(timeout).toHaveBeenCalledWith(2000);
    expect(response.status).toBe(502);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it.each([
    [
      "production",
      "https://project.example",
      "https://PROJECT.example:443/mcp/",
    ],
    ["development", "http://localhost:3000", "http://127.0.0.1:3000/mcp"],
  ] as const)(
    "in %s returns 502 without fetching its own origin",
    async (mode, host, endpoint) => {
      process.env.NODE_ENV = mode;
      process.env.NEXT_PUBLIC_HOST_SERVICE_URL = host;
      process.env.HOST_PUBLIC_MCP_URL = endpoint;
      const fetch = jest.spyOn(globalThis, "fetch");

      const response = await getServerCard();
      expect(response.status).toBe(502);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(fetch).not.toHaveBeenCalled();
    },
  );
});
