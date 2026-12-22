/**
 * BDD Suite: employee MCP discovery
 * Given a profile and a request to read its configured tools
 * When a caller authenticates and the server advertises its catalog
 * Then the caller receives the available tools and no session or credentials escape.
 */
import { Hono } from "hono";
import { Handler } from "./index";
import { Service as Catalog } from "../../../../../../../../service/startup/social-module/profile/mcp/catalog";
import { Service as Client } from "../../../../../../../../service/startup/social-module/profile/mcp/singlepagestartup-client";

function fixture(token?: string, ownerId = "manager") {
  const sessions = new Set<string>();
  const tokens: string[] = [];
  const client = new Client({
    mcpUrl: "https://mcp.example.test/mcp",
    exchangeSecret: "test-secret",
    fetch: jest.fn(async (_url: unknown, init?: RequestInit) => {
      const { subject_token } = JSON.parse(String(init?.body));
      tokens.push(subject_token);
      if (subject_token !== "sender-token")
        return new Response(null, { status: 403 });
      return Response.json({
        access_token: "catalog-token",
        token_type: "Bearer",
        expires_in: 300,
        scope: "mcp:content",
      });
    }) as unknown as typeof fetch,
    async createWireClient({ accessToken }) {
      if (accessToken !== "catalog-token")
        throw new Error("Unrecognized credential");
      sessions.add(accessToken);
      return {
        listTools: async () => ({
          tools: [{ name: "module-list", inputSchema: { type: "object" } }],
        }),
        callTool: async () => {
          throw new Error("Discovery cannot run a tool");
        },
        close: async () => {
          sessions.delete(accessToken);
        },
      };
    },
  });
  const catalog = new Catalog(client);
  const service = {
    modules: {
      social: {
        profile: {
          findById: async () => ({
            id: "employee-profile",
            allowedMcpServerIds: ["singlepagestartup"],
          }),
        },
      },
    },
    me: async ({ token: caller }: { token: string }) =>
      caller === token ? { id: ownerId, variant: "default" } : undefined,
    socialModuleProfileMcpCatalogOpen: catalog.open.bind(catalog),
  };
  const handler = new Handler(service as never);
  const app = new Hono().get("/:id/:socialModuleProfileId", (ctx) =>
    handler.execute(ctx, undefined),
  );
  const execute = () =>
    app.request("/manager/employee-profile", {
      headers: token ? { authorization: "Bearer " + token } : {},
    });
  return { execute, tokens, sessions };
}

it("discovers configured tools through the caller's own MCP session and closes it", async () => {
  const { execute, tokens, sessions } = fixture("sender-token");
  const response = await execute();
  expect(response.status).toBe(200);
  const body = await response.json();
  expect(body).toMatchObject({
    data: {
      connected: [
        { id: "singlepagestartup", tools: [{ name: "module-list" }] },
      ],
    },
  });
  expect(JSON.stringify(body)).not.toMatch(
    /sender-token|catalog-token|test-secret/,
  );
  expect(tokens).toEqual(["sender-token"]);
  expect(sessions.size).toBe(0);
});

it.each([
  [undefined, "manager", 401],
  ["other-token", "other-user", 403],
] as const)(
  "refuses catalog discovery without the caller's identity (%s)",
  async (token, ownerId, status) => {
    const { execute, tokens, sessions } = fixture(token, ownerId);
    const response = await execute();
    expect(response.status).toBe(status);
    expect(tokens).toEqual([]);
    expect(sessions.size).toBe(0);
  },
);
