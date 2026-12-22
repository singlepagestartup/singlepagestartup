import { createServer } from "node:http";
import { once } from "node:events";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { getRequestAuth } from "../../../apps/mcp/lib/http-auth";
import {
  handleInternalRbacSubjectTokenExchange,
  isInternalRbacSubjectTokenExchangeRoute,
} from "../../../apps/mcp/lib/oauth";
import { readRequestBody } from "../../../apps/mcp/lib/request-body";

export const source =
  "https://github.com/singlepagestartup/singlepagestartup/tree/main/libs/modules";
const directory =
  "https://api.github.com/repos/singlepagestartup/singlepagestartup/contents/libs/modules?ref=main";

// This context never inherits a visitor's cookies, the provider key or the MCP token.
// No model-provided URLs, scripts, redirects or subresources are allowed.
async function readModules(browser, { unavailable, onResponse }) {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    serviceWorkers: "block",
  });
  try {
    await context.route("**/*", (route) => {
      const request = route.request();
      if (request.url() !== directory || request.method() !== "GET")
        return route.abort();
      if (unavailable) {
        return route.fulfill({
          status: 503,
          json: { message: "Service Unavailable" },
        });
      }
      return route
        .fetch({ maxRedirects: 0, timeout: 16000 })
        .then((response) => route.fulfill({ response }))
        .catch(() => route.abort());
    });
    const page = await context.newPage();
    const response = await page.goto(directory, { timeout: 20000 });
    onResponse(response?.status());
    if (response?.status() !== 200 || response.url() !== directory)
      throw new Error("GitHub did not return the SPS module directory");
    const rows = await response.json();
    const modules = rows
      .filter(
        (row) =>
          row.type === "dir" &&
          row.path === "libs/modules/" + row.name &&
          /^[a-z0-9-]+$/.test(row.name),
      )
      .map((row) => row.name)
      .sort();
    if (!modules.length) throw new Error("Empty GitHub directory");
    return { source, modules };
  } finally {
    await context.close();
  }
}

export async function startRepositoryBrowser(
  browser,
  { unavailableFor = new Set() } = {},
) {
  const attempts = [];
  const reads = [];
  const server = createServer(async (req, res) => {
    try {
      if (req.headers.origin || req.method !== "POST") {
        res.writeHead(405).end();
        return;
      }
      if (isInternalRbacSubjectTokenExchangeRoute(req.url)) {
        await handleInternalRbacSubjectTokenExchange(req, res);
        return;
      }
      if (req.url !== "/mcp") {
        res.writeHead(404).end();
        return;
      }
      const auth = await getRequestAuth(req);
      if (!auth.ok || !auth.rbacSubjectId) {
        res.writeHead(401).end();
        return;
      }
      const body = JSON.parse(await readRequestBody(req, 65536));
      const mcp = new McpServer({
        name: "sps-repository-browser",
        version: "1.0.0",
      });
      mcp.registerTool(
        "browser_read_sps_modules",
        {
          description:
            "Open the public SinglePageStartup GitHub repository in Chromium and list the current directories of libs/modules on main. No input required.",
          inputSchema: {},
          annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async () => {
          const result = await readModules(browser, {
            unavailable: unavailableFor.has(auth.rbacSubjectId),
            onResponse: (status) =>
              attempts.push({ subject: auth.rbacSubjectId, status }),
          });
          reads.push({ ...result, subject: auth.rbacSubjectId });
          return { content: [{ type: "text", text: JSON.stringify(result) }] };
        },
      );
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
        enableJsonResponse: true,
      });
      res.on("close", () => void mcp.close());
      await mcp.connect(transport);
      await transport.handleRequest(req, res, body);
    } catch {
      if (!res.headersSent) res.writeHead(500);
      res.end();
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return {
    url: "http://127.0.0.1:" + server.address().port + "/mcp",
    reads,
    attempts,
    stop: () =>
      new Promise((resolve) => {
        server.close(resolve);
        server.closeAllConnections();
      }),
  };
}
