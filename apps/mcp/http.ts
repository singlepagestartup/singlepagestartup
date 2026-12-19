import "./env";
import { randomUUID } from "node:crypto";
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import type { AuthInfo } from "@modelcontextprotocol/sdk/server/auth/types.js";
import { isInitializeRequest } from "@modelcontextprotocol/sdk/types.js";
import {
  assessConfiguredSecrets,
  formatSecretAssessment,
  isFatalSecretAssessment,
  MCP_CHECKED_SECRET_NAMES,
  MCP_SERVER_CARD_PATH,
} from "@sps/shared-utils";
import { createMcpServer } from "./actions.js";
import {
  installMcpFetchAuthForwarding,
  runWithMcpRequestAuthContext,
} from "./lib/auth-context.js";
import { getOAuthAuthenticationPage } from "./lib/oauth-authentication-page.js";
import { getHeader, getRequestAuth } from "./lib/http-auth.js";
import {
  getMcpPublicUrl,
  getProtectedResourceMetadata,
  getWwwAuthenticateHeader,
  handleInternalRbacSubjectTokenExchange,
  handleOAuthRequest,
  isInternalRbacSubjectTokenExchangeRoute,
  isOAuthRoute,
} from "./lib/oauth.js";
import {
  readRequestBody,
  RequestBodyTooLargeError,
} from "./lib/request-body.js";
import { sendMcpServerCard } from "./lib/server-card.js";
import { McpSessionStore } from "./lib/session-store.js";

const DEFAULT_MAX_BODY_BYTES = 4 * 1024 * 1024;
const DEFAULT_SESSION_IDLE_TTL_SECONDS = 24 * 60 * 60;
const DEFAULT_MAX_SESSIONS = 500;
const SESSION_SWEEP_INTERVAL_MS = 60 * 1000;

const secretFindings = assessConfiguredSecrets(
  process.env,
  MCP_CHECKED_SECRET_NAMES,
).filter((assessment) => assessment.verdict !== "ok");

for (const finding of secretFindings) {
  console.warn(`[secret-strength] ${formatSecretAssessment(finding)}`);
}

const fatalSecretFindings = secretFindings.filter(isFatalSecretAssessment);

if (fatalSecretFindings.length > 0) {
  if (process.env["MCP_SECRET_STRENGTH"] === "report") {
    console.warn(
      "[secret-strength] Starting anyway because MCP_SECRET_STRENGTH=report. " +
        "This service is running on an authorization secret that can be " +
        "found offline. See tools/deployer/README.md for the rotation steps.",
    );
  } else {
    console.error(
      "[secret-strength] Refusing to start. Rotate the values listed above, " +
        "as described in tools/deployer/README.md. Set MCP_SECRET_STRENGTH=report " +
        "to start anyway while a rotation is scheduled.",
    );
    process.exit(1);
  }
}

const sessions = new McpSessionStore<StreamableHTTPServerTransport>({
  idleTtlSeconds:
    Number(process.env["MCP_SERVICE_HTTP_SESSION_IDLE_TTL_SECONDS"]) ||
    DEFAULT_SESSION_IDLE_TTL_SECONDS,
  maxSessions:
    Number(process.env["MCP_SERVICE_HTTP_MAX_SESSIONS"]) ||
    DEFAULT_MAX_SESSIONS,
});
const maxBodyBytes =
  Number(process.env["MCP_SERVICE_HTTP_MAX_BODY_BYTES"]) ||
  DEFAULT_MAX_BODY_BYTES;
const host = process.env["MCP_SERVICE_HTTP_HOST"] || "127.0.0.1";
const port = Number(process.env["MCP_SERVICE_HTTP_PORT"] || 3001);

installMcpFetchAuthForwarding();
setInterval(() => sessions.closeIdle(), SESSION_SWEEP_INTERVAL_MS).unref();

const server = createServer(async (req, res) => {
  try {
    const url = getRequestUrl(req);

    if (url.pathname === MCP_SERVER_CARD_PATH) {
      return sendMcpServerCard(req, res);
    }

    setCorsHeaders(req, res);

    if (req.method === "OPTIONS") {
      return sendOptions(res);
    }

    if (
      url.pathname === "/" &&
      (req.method === "GET" || req.method === "HEAD")
    ) {
      res.writeHead(302, { Location: "/authentication/oauth" });
      return res.end();
    }

    if (url.pathname === "/authentication/oauth") {
      return sendHtml(res, 200, getOAuthAuthenticationPage());
    }

    if (isInternalRbacSubjectTokenExchangeRoute(url.pathname)) {
      return handleInternalRbacSubjectTokenExchange(req, res);
    }

    if (isOAuthRoute(url.pathname)) {
      return handleOAuthRequest(req, res, url);
    }

    if (url.pathname !== "/mcp") {
      return sendJson(res, 404, { error: "not_found" });
    }

    if (!isAllowedOrigin(req)) {
      return sendJson(res, 403, { error: "invalid_origin" });
    }

    const requestAuth = await getRequestAuth(req);

    if (!requestAuth.ok) {
      return sendUnauthorized(res, requestAuth.message);
    }

    const sessionId = getHeader(req, "mcp-session-id");
    const existingTransport = sessionId ? sessions.get(sessionId) : undefined;
    let parsedBody;
    if (req.method === "POST") {
      parsedBody = await readJsonBody(req, res);
    } else {
      parsedBody = undefined;
    }

    if (req.method === "POST" && parsedBody === undefined) {
      return;
    }

    if (sessionId && !existingTransport) {
      return sendJson(res, 404, {
        jsonrpc: "2.0",
        error: {
          code: -32001,
          message: "Session not found",
        },
        id: null,
      });
    }

    let transport = existingTransport;
    if (
      !transport &&
      req.method === "POST" &&
      isInitializeRequest(parsedBody)
    ) {
      transport = await createHttpSession();
    }

    if (!transport) {
      return sendJson(res, 400, {
        jsonrpc: "2.0",
        error: {
          code: -32000,
          message: "Invalid or missing MCP session ID",
        },
        id: null,
      });
    }

    const authInfo: AuthInfo = {
      token: requestAuth.token,
      clientId: requestAuth.clientId,
      scopes: requestAuth.scopes,
      expiresAt: requestAuth.expiresAt,
      resource: new URL(getMcpPublicUrl()),
      extra: {
        rbacSubjectId: requestAuth.rbacSubjectId,
      },
    };
    const authenticatedReq = req as IncomingMessage & { auth?: AuthInfo };
    authenticatedReq.auth = authInfo;

    await runWithMcpRequestAuthContext(
      {
        authorization: requestAuth.authorization,
        rbacSecretKey: requestAuth.rbacSecretKey,
        clientId: requestAuth.clientId,
        scopes: requestAuth.scopes,
        expiresAt: requestAuth.expiresAt,
      },
      () => transport.handleRequest(authenticatedReq, res, parsedBody),
    );
  } catch (error) {
    console.error("MCP HTTP error:", error);

    if (!res.headersSent) {
      sendJson(res, 500, { error: "server_error" });
    } else {
      res.end();
    }
  }
});

server.listen(port, host, () => {
  const publicUrl = getMcpPublicUrl();
  console.log(
    `MCP Streamable HTTP server listening on http://${host}:${port}/mcp`,
  );
  console.log(`MCP public resource URL: ${publicUrl}`);
  console.log(
    "MCP protected resource metadata:",
    getProtectedResourceMetadata(),
  );
});

async function createHttpSession() {
  const mcp = createMcpServer();
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: () => randomUUID(),
    onsessioninitialized: (sessionId) => {
      sessions.add(sessionId, transport);
    },
    onsessionclosed: (sessionId) => {
      sessions.delete(sessionId);
    },
  });

  transport.onclose = () => {
    if (transport.sessionId) {
      sessions.delete(transport.sessionId);
    }
  };
  transport.onerror = (error) => {
    console.error("MCP transport error:", error);
  };

  await mcp.connect(transport);

  return transport;
}

function isAllowedOrigin(req: IncomingMessage) {
  const origin = getHeader(req, "origin");

  if (!origin) {
    return true;
  }

  const allowedOrigins = (process.env["MCP_SERVICE_ALLOWED_ORIGINS"] || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

  if (!allowedOrigins.length) {
    return true;
  }

  return allowedOrigins.includes(origin);
}

function getRequestUrl(req: IncomingMessage) {
  const hostHeader = req.headers.host || `${host}:${port}`;

  return new URL(req.url || "/", `http://${hostHeader}`);
}

async function readJsonBody(req: IncomingMessage, res: ServerResponse) {
  try {
    const raw = await readRequestBody(req, maxBodyBytes);

    return JSON.parse(raw) as unknown;
  } catch (error) {
    if (error instanceof RequestBodyTooLargeError) {
      sendJson(res, 413, {
        jsonrpc: "2.0",
        error: {
          code: -32000,
          message: error.message,
        },
        id: null,
      });

      return undefined;
    }

    sendJson(res, 400, {
      jsonrpc: "2.0",
      error: {
        code: -32700,
        message: error instanceof Error ? error.message : "Parse error",
      },
      id: null,
    });

    return undefined;
  }
}

function sendOptions(res: ServerResponse) {
  res.statusCode = 204;
  res.end();
}

function setCorsHeaders(req: IncomingMessage, res: ServerResponse) {
  const origin = getHeader(req, "origin");

  res.setHeader("Access-Control-Allow-Origin", origin || "*");
  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,DELETE,OPTIONS");
  res.setHeader(
    "Access-Control-Allow-Headers",
    [
      "Accept",
      "Authorization",
      "Content-Type",
      "Last-Event-ID",
      "Mcp-Session-Id",
      "MCP-Protocol-Version",
      "X-RBAC-SECRET-KEY",
      "x-custom-auth-headers",
    ].join(","),
  );
  res.setHeader(
    "Access-Control-Expose-Headers",
    "Mcp-Session-Id,MCP-Protocol-Version,WWW-Authenticate",
  );
}

function sendUnauthorized(res: ServerResponse, message: string) {
  res.statusCode = 401;
  res.setHeader("WWW-Authenticate", getWwwAuthenticateHeader());
  res.setHeader("Content-Type", "application/json");
  res.end(
    JSON.stringify({
      error: "unauthorized",
      error_description: message,
    }),
  );
}

function sendHtml(res: ServerResponse, status: number, body: string) {
  res.statusCode = status;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.end(body);
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(body));
}
