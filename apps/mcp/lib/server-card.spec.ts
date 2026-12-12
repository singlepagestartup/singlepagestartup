import { IncomingMessage, ServerResponse } from "node:http";
import { Socket } from "node:net";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createMcpServer } from "../actions";
import packageJson from "../package.json";
import { sendMcpServerCard } from "./server-card";

function requestServerCard(method: string) {
  const request = new IncomingMessage(new Socket());
  request.method = method;
  request.headers.origin = "https://discovery.example.com";
  const response = new ServerResponse(request);
  const end = jest.spyOn(response, "end");

  sendMcpServerCard(request, response);

  return { response, body: end.mock.calls[0]?.[0] };
}

describe("MCP server card", () => {
  beforeEach(() => {
    jest.replaceProperty(process, "env", {
      ...process.env,
      NODE_ENV: "development",
      HOST_PUBLIC_MCP_URL: undefined,
      MCP_SERVICE_PUBLIC_URL: undefined,
      MCP_SERVICE_PUBLIC_BASE_URL: undefined,
      MCP_SERVER_NAME: undefined,
      MCP_SERVER_VERSION: undefined,
    });
  });

  afterEach(() => jest.restoreAllMocks());

  it("serves loopback discovery on GET and HEAD without authentication", () => {
    const get = requestServerCard("GET");
    const head = requestServerCard("HEAD");

    expect(get.response.statusCode).toBe(200);
    expect(get.response.getHeaders()).toMatchObject({
      "access-control-allow-origin": "*",
      "content-type": "application/mcp-server-card+json",
    });
    expect(JSON.parse(String(get.body))).toEqual({
      serverInfo: { name: packageJson.name, version: packageJson.version },
      transport: {
        type: "streamable-http",
        endpoint: "http://127.0.0.1:3001/mcp",
      },
      capabilities: { resources: true, tools: true, prompts: true },
    });
    expect(head.response.statusCode).toBe(200);
    expect(head.response.getHeaders()).toEqual(get.response.getHeaders());
    expect(head.body).toBeUndefined();
  });

  it("publishes the local card when discovery uses a loopback alias on the same port", () => {
    process.env["HOST_PUBLIC_MCP_URL"] = "http://localhost:3001";

    const { response, body } = requestServerCard("GET");

    expect(response.statusCode).toBe(200);
    expect(JSON.parse(String(body)).transport.endpoint).toBe(
      "http://127.0.0.1:3001/mcp",
    );
  });

  it.each([
    undefined,
    "",
    "https://another.example.com/mcp",
    "http://mcp.example.com/mcp",
  ])(
    "withholds the production card for discovery setting %s",
    (advertisedUrl) => {
      process.env["NODE_ENV"] = "production";
      process.env["MCP_SERVICE_PUBLIC_URL"] = "https://mcp.example.com/mcp";
      process.env["HOST_PUBLIC_MCP_URL"] = advertisedUrl;

      const { response, body } = requestServerCard("GET");

      expect(response.statusCode).toBe(404);
      expect(response.getHeader("Cache-Control")).toBe("no-store");
      expect(body).toBeUndefined();
    },
  );

  it("publishes the configured MCP identity and the initialized capabilities", async () => {
    process.env["NODE_ENV"] = "production";
    process.env["MCP_SERVICE_PUBLIC_URL"] = "https://mcp.example.com/mcp";
    process.env["HOST_PUBLIC_MCP_URL"] = "https://MCP.EXAMPLE.COM:443/mcp/";
    process.env["MCP_SERVER_NAME"] = "project-mcp";
    process.env["MCP_SERVER_VERSION"] = "2.1.0";

    const server = createMcpServer();
    const client = new Client({ name: "server-card-test", version: "1.0.0" });
    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair();
    await server.connect(serverTransport);

    try {
      await client.connect(clientTransport);
      const { response, body } = requestServerCard("GET");

      expect(response.statusCode).toBe(200);
      expect(client.getServerVersion()).toEqual({
        name: "project-mcp",
        version: "2.1.0",
      });
      expect(JSON.parse(String(body))).toEqual({
        serverInfo: client.getServerVersion(),
        transport: {
          type: "streamable-http",
          endpoint: "https://mcp.example.com/mcp",
        },
        capabilities: Object.fromEntries(
          Object.keys(client.getServerCapabilities() ?? {}).map(
            (capability) => [capability, true],
          ),
        ),
      });
    } finally {
      await client.close();
      await server.close();
    }
  });
});
