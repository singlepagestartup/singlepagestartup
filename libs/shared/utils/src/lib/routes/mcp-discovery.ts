function discoveryUrl(value: string) {
  if (!/^https?:\/\//i.test(value) || /[\s\\?#]/.test(value)) {
    return undefined;
  }

  try {
    const url = new URL(value);
    return url.username || url.password ? undefined : url;
  } catch {
    return undefined;
  }
}

function loopbackPath(value: string) {
  // Match the configured spelling before URL can normalize hosts and paths.
  const match =
    /^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(\/.*)?$/i.exec(
      value,
    );
  return match ? (match[1] ?? "/") : undefined;
}

export function resolveMcpDiscovery(
  hostUrl: string,
  mcpUrl: string | undefined,
) {
  if (!mcpUrl) return undefined;

  const host = discoveryUrl(hostUrl);
  const endpoint = discoveryUrl(mcpUrl);
  if (!host || !endpoint) return undefined;

  const localHost =
    process.env.NODE_ENV === "development" && loopbackPath(hostUrl) === "/";
  if (host.protocol !== "https:" && !localHost) return undefined;

  const localEndpointPath = localHost ? loopbackPath(mcpUrl) : undefined;
  if (endpoint.protocol !== "https:" && !localEndpointPath) return undefined;

  if (
    localEndpointPath !== "/" &&
    !["/mcp", "/mcp/"].includes(localEndpointPath ?? endpoint.pathname)
  ) {
    return undefined;
  }

  endpoint.pathname = "/mcp";
  return { host, endpoint };
}
