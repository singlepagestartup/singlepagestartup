import type { IncomingMessage } from "node:http";
import { rbacSecretMatches } from "@sps/backend-utils/rbac-secret";
import { MCP_SCOPES } from "./auth";
import { verifyMcpAccessToken } from "./oauth";

export function getHeader(req: IncomingMessage, name: string) {
  const value = req.headers[name.toLowerCase()];

  if (Array.isArray(value)) {
    return value[0];
  }

  return value;
}

export async function getRequestAuth(req: IncomingMessage): Promise<
  | {
      ok: true;
      token: string;
      clientId: string;
      scopes: string[];
      expiresAt?: number;
      rbacSubjectId?: string;
      authorization?: string;
      rbacSecretKey?: string;
    }
  | { ok: false; message: string }
> {
  // OAuth identifies the connection; API RBAC owns operation permissions.
  const authorization = getHeader(req, "authorization");
  const bearerToken = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];

  if (bearerToken) {
    try {
      const verified = await verifyMcpAccessToken(bearerToken);

      return {
        ok: true,
        token: verified.token,
        clientId: verified.clientId,
        scopes: verified.scopes,
        expiresAt: verified.expiresAt,
        rbacSubjectId: verified.rbacSubjectId,
        authorization: `Bearer ${verified.rbacSubjectAuthenticationJwt}`,
      };
    } catch (error) {
      return {
        ok: false,
        message: error instanceof Error ? error.message : "Invalid token",
      };
    }
  }

  if (process.env["MCP_SERVICE_ALLOW_RBAC_SECRET_FALLBACK"] === "true") {
    const providedSecret = getHeader(req, "x-rbac-secret-key");

    if (
      providedSecret &&
      rbacSecretMatches(providedSecret, {
        configuredSecret: process.env["RBAC_SECRET_KEY"],
      })
    ) {
      return {
        ok: true,
        token: "rbac-secret-key",
        clientId: "rbac-secret-key",
        scopes: [...MCP_SCOPES],
        rbacSecretKey: providedSecret,
      };
    }
  }

  if (process.env["MCP_SERVICE_AUTH_REQUIRED"] === "false") {
    return {
      ok: true,
      token: "anonymous",
      clientId: "anonymous",
      scopes: [...MCP_SCOPES],
    };
  }

  return {
    ok: false,
    message:
      process.env["MCP_SERVICE_ALLOW_RBAC_SECRET_FALLBACK"] === "true"
        ? "Authentication error. Provide Authorization: Bearer <mcp_access_token> or X-RBAC-SECRET-KEY"
        : "Authentication error. Provide Authorization: Bearer <mcp_access_token>",
  };
}
