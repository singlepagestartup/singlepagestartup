import type { IncomingMessage, ServerResponse } from "node:http";
import {
  matchesMcpDiscoveryOrigin,
  MCP_SERVER_CARD_MEDIA_TYPE,
  resolveMcpPublicEndpoint,
} from "@sps/shared-utils";
import { mcpCapabilities } from "../actions";
import { getMcpPublicUrl } from "./oauth";
import { getMcpServerInfo } from "./server-info";

export function sendMcpServerCard(req: IncomingMessage, res: ServerResponse) {
  const allowLoopback = process.env["NODE_ENV"] !== "production";
  const endpoint = resolveMcpPublicEndpoint(getMcpPublicUrl(), allowLoopback);
  const advertisedUrl = process.env["HOST_PUBLIC_MCP_URL"];
  const advertisedEndpoint = resolveMcpPublicEndpoint(
    advertisedUrl,
    allowLoopback,
  );
  const localDefault =
    advertisedUrl === undefined && endpoint?.protocol === "http:";
  const optedIn =
    endpoint &&
    advertisedEndpoint &&
    matchesMcpDiscoveryOrigin(endpoint, advertisedEndpoint, allowLoopback);

  if (!endpoint || (!localDefault && !optedIn)) {
    res.statusCode = 404;
    res.setHeader("Cache-Control", "no-store");
    return res.end();
  }

  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");

  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    return res.end();
  }

  if (req.method !== "GET" && req.method !== "HEAD") {
    res.statusCode = 405;
    res.setHeader("Allow", "GET, HEAD, OPTIONS");
    return res.end();
  }

  const body = JSON.stringify({
    serverInfo: getMcpServerInfo(),
    transport: { type: "streamable-http", endpoint: endpoint.href },
    capabilities: mcpCapabilities,
  });

  res.setHeader("Cache-Control", "public, max-age=0, s-maxage=60");
  res.setHeader("Content-Type", MCP_SERVER_CARD_MEDIA_TYPE);
  res.setHeader("Content-Length", Buffer.byteLength(body));
  return res.end(req.method === "HEAD" ? undefined : body);
}
